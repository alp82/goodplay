import { type MadeUpItem, madeUpItemId } from "./wikidata.ts";

/** An article as English Wikipedia keeps it, with a number far above any real one. */
export interface MadeUpArticle {
  id: number;
  title: string;
  revision: number;
  /** Its item on Wikidata. */
  item?: string;
  text: string;
}

export const madeUpArticleId = (number: number): number => 2_000_000_000 + number;

/** A game of 1993 that no critic on IGDB knows, so that only the magazines of its time have a score for it. */
export const HOOKLINE: MadeUpItem = {
  item: madeUpItemId(30), version: 100, labels: { en: "Hookline" },
  claims: { P31: ["Q7889"], P577: ["1993-07-23T00:00:00Z"], P5794: [{ value: "hookline", number: "30" }] },
  reviews: [
    // The same magazine as in the article, which is heard instead. Its address is none.
    { by: "Q591573", score: "40/40", url: "javascript:alert(1)" },
    { by: "Q3100340", score: "81%", url: "https://example.com/made-up/generation-4" },
    // What must never get in: a collector's own number, and a magazine's that somebody found there.
    { by: "Q150248", score: "99/100" },
    { by: "Q45836", score: "9.9/10", statedIn: "Q150248" },
    { by: "Q207708", score: "9.8/10", url: "https://www.metacritic.com/game/FORBIDDEN-6" },
    { by: "Q117190337", score: "98/100" },
  ],
};

const cite = (name: string, more = "") => `{{cite web |url=https://example.com/made-up/${name} |title=A review |last=FORBIDDEN-WRITER ${more}}}`;

/** Every article is invented, and so is every number in it. */
export function madeUpArticles(): MadeUpArticle[] {
  return [
    {
      id: madeUpArticleId(1), title: "Made-up Ashfall Keep", revision: 100, item: madeUpItemId(1),
      text: `'''Ashfall Keep''' has {{Infobox video game | title = Ashfall Keep }} and Metacritic called it FORBIDDEN.
{{Video game reviews
| MC = (PC) 84/100<ref>${cite("mc")}</ref>
| MC_PS4 = 83/100
| GR = 84.55%<ref name="gr"/>
| OC = 91% recommend<ref>[https://opencritic.com/game/1/FORBIDDEN OpenCritic]</ref>
| agg1 = [[Metacritic]] user score | agg1Score = 7.7/10
| rev1 = [[GameRankings]] | rev1Score = 84%
| IGN = 8.8/10<ref name=ign />
| GSpot = 8/10<ref name="spot">{{cite web |url=https://www.metacritic.com/game/FORBIDDEN-7 |title=Critic reviews}}</ref>
| GRadar = {{Rating|4.5|5}}<ref>${cite("radar", "|archive-url=https://web.archive.org/web/2019/https://example.com/made-up/radar |url-status=dead")}</ref>
| Edge = Recommended
| award1Pub = ''[[Edge]]'' | award1 = Game of the year
}}
<ref name="ign">${cite("ign", "|archive-url=https://web.archive.org/web/2019/https://example.com/made-up/ign |url-status=live")}</ref>`,
    },
    {
      id: madeUpArticleId(30), title: "Made-up Hookline?", revision: 100, item: madeUpItemId(30),
      text: `{{Video game reviews
<!-- | GSpot = 1/10 -->
| title = Reception
| Fam = 8/10, 7/10, 8/10, 7/10<ref>{{cite magazine |title=New games cross review |magazine=[[Famitsu]]}}</ref>
| EGM_SNES = 8.5/10
| EGM_SMD = 7.5/10{{efn|One critic gave it 2/10.}}
| 1UP = B+
| rev1 = ''{{ill|Play Time (magazine)|lt=Play Time|de|Play Time}}''
| rev1Score = 77% <small>([[Super Nintendo Entertainment System|SNES]])</small><ref>${cite("play-time")}</ref>
}}
{{Video game reviews | title = Hookline II | GI = 2/10 }}`,
    },
    // Nobody knows an item for this one, and the table of the next holds nothing that we take.
    { id: madeUpArticleId(70), title: "Made-up Marsh", revision: 100, text: "{{VG reviews|IGN=5/10}}" },
    { id: madeUpArticleId(71), title: "Made-up Moor", revision: 100, item: madeUpItemId(99), text: "{{Video game reviews|MC=61/100}}" },
    // Without a table it is in no list.
    { id: madeUpArticleId(80), title: "Made-up Fen", revision: 100, item: madeUpItemId(10), text: "No reviews here." },
  ];
}
