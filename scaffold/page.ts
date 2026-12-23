import type { Names } from "./names.ts";
import type { Plan } from "./plan.ts";

export function addPage(plan: Plan, { kebab, pascal, title }: Names): string[] {
  const text = JSON.stringify(title);
  plan.above("app/routes.ts", '  route("about", ', `  route("${kebab}", "routes/${kebab}.tsx"),`);
  plan.create(`app/routes/${kebab}.tsx`, `import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { EmptySpot } from "../components/empty-spot";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import type { Route } from "./+types/${kebab}";

const TITLE = ${text};

export async function loader(_: Route.LoaderArgs) {
  // SCAFFOLD: the games of this page, from a function in core/catalog/. These are the newest ones.
  const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ sort: "newest" })));
  return { games };
}

export default function ${pascal}Page({ loaderData }: Route.ComponentProps) {
  const { games } = loaderData;
  return (
    <main id="content">
      <title>{\`\${TITLE} - Goodplay\`}</title>
      <h1>{TITLE}</h1>
      {games.length > 0 ? (
        <section className="results" aria-label={TITLE}>
          <Wall games={games} name="${kebab}" inOrder first />
        </section>
      ) : (
        <EmptySpot>
          <h2>Nothing here yet</h2>
        </EmptySpot>
      )}
    </main>
  );
}
`);
  plan.create(`test/${kebab}-page.test.ts`, `import { describe, expect, test } from "vitest";
import { testDatabase } from "./support/database.ts";
import { hungIn, openPages } from "./support/pages.ts";

const sql = await testDatabase();
const request = openPages(sql);

describe(${JSON.stringify(`the page "${title}"`)}, () => {
  test("hangs its games, credits IGDB and says that they are made up", async () => {
    const response = await request("/${kebab}");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<a href="https://www.igdb.com/">IGDB.com</a>');
    expect(html).toContain("None of these games or scores are real");
    // SCAFFOLD: which games hang here, and in which order.
    expect(hungIn(html).length).toBeGreaterThan(8);
  });
});
`);
  return [
    `Open it: npm run demo, then GOODPLAY_DATABASE=goodplay_demo npm run dev -- --port 15480, and http://127.0.0.1:15480/${kebab}`,
    "Lead to it from another page, or from the header in app/root.tsx.",
    "Go on with docs/recipes/page.md.",
  ];
}
