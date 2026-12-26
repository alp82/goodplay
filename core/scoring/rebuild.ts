import type { Queryable, Transaction } from "../db/client.ts";
import type { Audience, Source } from "../sources.ts";
import { heldVotes, withMainGames } from "../matching/counts.ts";
import {
  fitScoreModel,
  QUANTILES,
  RULES,
  type ScoreModel,
  scoreGame,
  type ScoreStatistics,
  type SourceKey,
  type SourceValue,
} from "./score.ts";

const BATCH = 5000;

/**
 * One value per game, source and audience, from the votes that count for it.
 * A game with two Steam apps gets one share over both.
 */
export const currentValues = (sql: Queryable) => sql`
  select game_id, source, audience,
    case measure
      when 'positive-share' then 100 * sum(raw_value) / sum(scale_max)
      else sum(raw_value / scale_max * 100 * vote_count) / sum(vote_count)
    end as value,
    sum(vote_count)::int as votes, measure,
    case measure when 'positive-share' then sum(raw_value) else sum(raw_value * vote_count) / sum(vote_count) end as "rawValue",
    case measure when 'positive-share' then sum(scale_max) else max(scale_max) end as "scaleMax",
    array_agg(url order by vote_count desc, url) as urls
  from ${heldVotes(sql)} votes
  group by game_id, source, audience, measure`;

/** Measures the averages, then scores every game that anyone has rated. */
export async function rebuildScores(tx: Transaction, at: Date): Promise<ScoreModel> {
  await tx`create temp table current_values on commit drop as ${currentValues(tx)}`;
  await tx`create index on current_values (game_id)`;
  await tx`analyze current_values`;
  const model = fitScoreModel(await measure(tx));
  const [stored] = await tx<{ id: number }[]>`
    insert into score_models (parameters, created_at) values (${tx.json(model as never)}, ${at}) returning id`;
  await tx`delete from game_scores s where not exists (select from current_values v where v.game_id = s.game_id)`;
  let after = 0;
  for (;;) {
    const rows = await tx<ValueRow[]>`
      select * from current_values
      where game_id > ${after} and game_id <= coalesce((
        select max(game_id) from (
          select distinct game_id from current_values where game_id > ${after} order by game_id limit ${BATCH}
        ) batch
      ), 0)`;
    if (rows.length === 0) break;
    after = rows.reduce((highest, row) => Math.max(highest, row.game_id), after);
    await storeScores(tx, rows, model, stored!.id, at);
  }
  await tx`delete from score_models m where not exists (select from game_scores s where s.model_id = m.id) and id <> ${stored!.id}`;
  return model;
}

/** Scores a few games again with the averages of the last full rebuild. Returns them, with the main games of editions among them. */
export async function rescoreGames(tx: Transaction, changed: number[], at: Date): Promise<number[]> {
  if (changed.length === 0) return [];
  const gameIds = await withMainGames(tx, changed);
  let [model] = await tx<{ id: number; parameters: ScoreModel }[]>`
    select id, parameters from score_models order by id desc limit 1`;
  if (!model) {
    const parameters = fitScoreModel({ sources: {}, matched: null });
    [model] = await tx<{ id: number; parameters: ScoreModel }[]>`
      insert into score_models (parameters, created_at) values (${tx.json(parameters as never)}, ${at})
      returning id, parameters`;
  }
  const rows = await tx<ValueRow[]>`
    select * from (${currentValues(tx)}) v where game_id = any(${gameIds}::int[])`;
  await tx`
    delete from game_scores
    where game_id = any(${gameIds}::int[]) and game_id <> all(${rows.map((row) => row.game_id)}::int[])`;
  await storeScores(tx, rows, model!.parameters, model!.id, at);
  return gameIds;
}

interface ValueRow {
  game_id: number;
  source: Source;
  audience: Audience;
  value: number;
  votes: number;
  measure: "rating" | "positive-share";
  rawValue: number;
  scaleMax: number;
  urls: string[];
}

async function storeScores(
  tx: Transaction,
  rows: ValueRow[],
  model: ScoreModel,
  modelId: number,
  at: Date,
): Promise<void> {
  const scores = [...Map.groupBy(rows, (row) => row.game_id)].map(([gameId, values]) => {
    const score = scoreGame(
      values.map((row): SourceValue => ({
        source: row.source,
        audience: row.audience,
        value: row.value,
        votes: row.votes,
      })),
      model,
    )!;
    return {
      game_id: gameId,
      state: score.state,
      combined: score.combined,
      critics: score.critics.score,
      players: score.players.score,
      rank: score.rank,
      critic_votes: score.critics.votes,
      player_votes: score.players.votes,
      // Publish the evidence with the score. Imports can replace it before the next rebuild.
      breakdown: score.sources.map((part) => {
        const evidence = values.find((row) => row.source === part.source && row.audience === part.audience);
        if (!evidence) throw new Error("Missing source for a calculated score.");
        const { rawValue, scaleMax, urls } = evidence;
        return { ...part, measure: evidence.measure, rawValue, scaleMax, urls };
      }),
    };
  });
  await tx`
    insert into game_scores (
      game_id, model_id, state, combined, critics, players, rank, critic_votes, player_votes, breakdown, calculated_at)
    select game_id, ${modelId}::int, state, combined, critics, players, rank, critic_votes, player_votes, breakdown,
      ${at}::timestamptz
    from jsonb_to_recordset(${tx.json(scores as never)}) as s(
      game_id int, state text, combined real, critics real, players real, rank real,
      critic_votes int, player_votes int, breakdown jsonb)
    on conflict (game_id) do update set
      model_id = excluded.model_id, state = excluded.state, combined = excluded.combined,
      critics = excluded.critics, players = excluded.players, rank = excluded.rank,
      critic_votes = excluded.critic_votes, player_votes = excluded.player_votes,
      breakdown = excluded.breakdown, calculated_at = excluded.calculated_at`;
}

async function measure(tx: Transaction): Promise<ScoreStatistics> {
  const minimums = RULES.map(({ key, minimumVotes }) => ({ key, minimum: minimumVotes }));
  await tx`
    create temp table counted_values on commit drop as
    select v.game_id, m.key, v.value
    from current_values v
    join jsonb_to_recordset(${tx.json(minimums)}) as m(key text, minimum int)
      on m.key = v.source || ':' || v.audience and v.votes >= m.minimum`;
  const sources = await tx<{ key: SourceKey; games: number; mean: number }[]>`
    select key, count(*)::int as games, avg(value)::float8 as mean from counted_values group by key`;
  const [matched] = await tx<{ games: number; steam: number[] | null; igdb: number[] | null }[]>`
    select count(*)::int as games,
      percentile_cont(${QUANTILES}::float8[]) within group (order by steam.value::float8) as steam,
      percentile_cont(${QUANTILES}::float8[]) within group (order by igdb.value::float8) as igdb
    from counted_values steam
    join counted_values igdb on igdb.game_id = steam.game_id and igdb.key = 'igdb:players'
    where steam.key = 'steam:players'`;
  return {
    sources: Object.fromEntries(sources.map(({ key, ...measured }) => [key, measured])),
    matched: matched?.steam && matched.igdb ? { games: matched.games, steam: matched.steam, igdb: matched.igdb } : null,
  };
}
