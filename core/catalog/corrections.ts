import type { Transaction } from "../db/client.ts";

/**
 * What IGDB has wrong about a game that many people look for, and no rule can
 * see. It wins over the source in every rebuild. Before adding one, look for a
 * rule that finds all games like it, and correct it on IGDB too: when the source
 * says the same, take it out here.
 */
interface Correction {
  igdbId: number;
  /** What IGDB calls it, so that a reader knows which game this is. */
  game: string;
  name?: string;
  year?: number;
  /** The reviews are of a later game with the same name. */
  criticsElsewhere?: true;
  why: string;
}

export const CORRECTIONS: Correction[] = [
  { igdbId: 426, game: "Final Fantasy III (1994)", name: "Final Fantasy VI", why: "It was the third one only in America, until 1999. The third is a game of 1990." },
  { igdbId: 616, game: "Circle of Blood (1996)", name: "Broken Sword: The Shadow of the Templars", why: "The American name of its first year. Every part and version since is called Broken Sword." },
  { igdbId: 124693, game: "Serf City: Life is Feudal (1993)", name: "The Settlers", why: "The American name of the first Settlers." },
  { igdbId: 4348, game: "Out of This World (1991)", name: "Another World", why: "The American name. Its maker sells it as Another World everywhere." },
  { igdbId: 205229, game: "Dragon Warrior (1986)", name: "Dragon Quest", why: "In 1986 it was Dragon Quest. The American name came in 1989 and was given up in 2005." },
  { igdbId: 13, game: "Fallout: A Post Nuclear Role Playing Game (1997)", name: "Fallout", why: "The rest is a line from its box." },

  { igdbId: 1619, game: "Mortal Kombat II (1994)", year: 1993, why: "It was in arcades from 1993. IGDB has only the versions for homes." },
  { igdbId: 17245, game: "Daytona USA (1993)", year: 1994, why: "It was in arcades from March 1994. IGDB has the test of the year before." },
  { igdbId: 75854, game: "Lineage (without a year)", year: 1998, why: "It opened in Korea in September 1998." },
  { igdbId: 3119, game: "Metin2 (2006)", year: 2004, why: "It opened in Korea in 2004. IGDB has only the later versions for Europe." },
  { igdbId: 18597, game: "Clubhouse Games (2006)", year: 2005, why: "It came out in Japan in November 2005. IGDB has only the later releases." },
  { igdbId: 11544, game: "Paladins (2017)", year: 2018, why: "The full release was in May 2018. IGDB doesn't mark the earlier one as a test." },
  { igdbId: 16657, game: "UnderRail (2013)", year: 2015, why: "The full release was in December 2015. IGDB doesn't mark the earlier one as early access." },

  { igdbId: 7425, game: "The Witness (1983)", criticsElsewhere: true, why: "The reviews are of the game of 2016." },
  { igdbId: 13068, game: "The Godfather (1991)", criticsElsewhere: true, why: "The reviews are of the game of 2006." },
  { igdbId: 11896, game: "The Amazing Spider-Man (1990)", criticsElsewhere: true, why: "The reviews are of the game of 2012." },
  { igdbId: 12770, game: "Space Hulk (1993)", criticsElsewhere: true, why: "The reviews are of the game of 2013." },
  { igdbId: 49, game: "Syndicate (1993)", criticsElsewhere: true, why: "The reviews are of the game of 2012." },
];

/** Brings the table in line with the list. A game that this database doesn't have is left out. */
export async function storeCorrections(tx: Transaction): Promise<void> {
  const rows = CORRECTIONS.map(({ igdbId, name, year, criticsElsewhere, why }) => ({ igdb_id: igdbId, name, year, elsewhere: criticsElsewhere ?? false, why }));
  await tx`delete from corrections`;
  await tx`
    insert into corrections (game_id, name, release_year, critics_elsewhere, why)
    select g.id, c.name, c.year, c.elsewhere, c.why
    from jsonb_to_recordset(${tx.json(rows as never)}) as c(igdb_id int, name text, year smallint, elsewhere boolean, why text)
    join games g on g.igdb_id = c.igdb_id
    where exists (select from catalog_origin where origin = 'igdb')`;
}
