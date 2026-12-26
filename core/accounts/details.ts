import type { Database } from "../db/client.ts";
import type { Somebody } from "./accounts.ts";
import type { OutsideWay } from "./ways.ts";

export interface AccountDetails {
  email: string | null;
  hasPassword: boolean;
  outside: OutsideWay[];
  /** How many browsers are signed in, this one included. */
  devices: number;
  games: number;
}

/** Count each game once, also when a player has said something about an import. */
export async function accountDetails(sql: Database, { id, email }: Somebody): Promise<AccountDetails> {
  const [row] = await sql<[{ ways: string[]; devices: number; games: number }]>`
    select coalesce((select array_agg(way order by created_at) from account_ways where account_id = ${id}), '{}') as ways,
      (select count(*)::int from account_sessions where account_id = ${id} and expires_at > now()) as devices,
      (select count(*)::int from (select game_id from account_verdicts where account_id = ${id} and verdict is not null
        union select game_id from account_states where account_id = ${id} and state is not null
        union select (item->>0)::int from account_lists, jsonb_array_elements(steam_games) item where account_id = ${id}) said) as games`;
  const { ways, ...counts } = row;
  return { email, hasPassword: ways.includes("credential"), outside: ways.filter((way): way is OutsideWay => way !== "credential"), ...counts };
}
