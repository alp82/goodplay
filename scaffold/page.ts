import type { Names } from "./names.ts";
import type { Plan } from "./plan.ts";

export function addPage(plan: Plan, { kebab, pascal, title }: Names): string[] {
  const text = JSON.stringify(title);
  plan.above("app/routes.ts", '  route("about", ', `  route("${kebab}", "routes/${kebab}.tsx"),`);
  plan.above("test/pages.ts", '  "routes/about.tsx": [', `  "routes/${kebab}.tsx": [{ address: "/${kebab}", shows: ${text} }],`);
  plan.create(`app/texts/${kebab}.ts`, `import { both } from "../../core/language.ts";

// SCAFFOLD: the German texts. docs/recipes/language.md says how they sound.
export const title = both(${text}, ${text});
export const nothingYet = both("Nothing here yet", "Hier ist noch nichts");
`);
  plan.create(`app/routes/${kebab}.tsx`, `import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { EmptySpot } from "../components/empty-spot";
import { PageHead } from "../components/page-head";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import * as say from "../texts/${kebab}.ts";
import type { Route } from "./+types/${kebab}";

export async function loader(_: Route.LoaderArgs) {
  // SCAFFOLD: the games of this page, from a function in core/catalog/. These are the newest ones.
  const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ sort: "newest" })));
  return { games };
}

export default function ${pascal}Page({ loaderData }: Route.ComponentProps) {
  const { games } = loaderData;
  return (
    <main id="content">
      {/* SCAFFOLD: a description of 60 to 160 letters, for search engines and shared links. */}
      <PageHead title={say.title} path="/${kebab}" />
      <div className="title-line">
        <h1>{say.title}</h1>
      </div>
      {games.length > 0 ? (
        <section className="results" aria-label={say.title}>
          <Wall games={games} name="${kebab}" inOrder first />
        </section>
      ) : (
        <EmptySpot>
          <h2>{say.nothingYet}</h2>
        </EmptySpot>
      )}
    </main>
  );
}
`);
  plan.create(`test/${kebab}-page.test.ts`, `import { beforeAll, expect, test } from "vitest";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";
import { hungIn } from "./support/wall.ts";

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  open = await openSite(sql);
}, 60_000);

test("hangs its games", async () => {
  const response = await open("/${kebab}");
  expect(response.status).toBe(200);
  // SCAFFOLD: which games hang here, and in which order.
  expect(hungIn(await response.text()).length).toBeGreaterThan(8);
});
`);
  return [
    `Open it: npm run demo, then GOODPLAY_DATABASE=goodplay_demo npm run dev -- --port 15480, and http://127.0.0.1:15480/${kebab}`,
    "Lead to it from the page where somebody has the question.",
    "npm run verify opens it in browsers, by its entry in test/pages.ts, and asks for its weight.",
    "Go on with docs/recipes/page.md.",
  ];
}
