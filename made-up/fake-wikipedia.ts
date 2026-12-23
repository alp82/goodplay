import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { MadeUpArticle } from "./wikipedia.ts";

export interface FakeWikipedia {
  apiUrl: string;
  /** Every question, in order, with the name the program gave itself. */
  asked: { question: URLSearchParams; userAgent: string | undefined }[];
  /** Called before each answer. What it returns is sent instead. */
  interfere: ((question: URLSearchParams) => { status?: number; headers?: Record<string, string>; body?: string } | undefined) | null;
  /** How much goes into one answer. Wikipedia sends the rest when it is asked to continue. */
  most: { listed: number; texts: number };
  close(): Promise<void>;
}

type Page = Record<string, unknown>;
interface Answer {
  pages: Page[];
  next?: Record<string, string>;
}

/** Answers the questions of the importer like the interface of English Wikipedia. */
export async function startFakeWikipedia(articles: MadeUpArticle[]): Promise<FakeWikipedia> {
  const server = createServer((request, response) => {
    const question = new URL(request.url ?? "/", "http://127.0.0.1").searchParams;
    fake.asked.push({ question, userAgent: request.headers["user-agent"] });
    const instead = fake.interfere?.(question);
    if (instead) return response.writeHead(instead.status ?? 200, instead.headers).end(instead.body);
    const { pages, next } = question.has("generator") ? list(articles, question, fake.most.listed) : texts(articles, question, fake.most.texts);
    return response.writeHead(200, { "content-type": "application/json" })
      .end(JSON.stringify({ ...(next ? { continue: { continue: "||", ...next } } : { batchcomplete: true }), query: { pages } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: FakeWikipedia = {
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/w/api.php`,
    asked: [],
    interfere: null,
    most: { listed: 500, texts: 50 },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}

/** The articles with a table. Their items come in an answer of their own, as they do when there are many. */
function list(articles: MadeUpArticle[], question: URLSearchParams, most: number): Answer {
  const listed = articles.filter(({ text }) => /\{\{(Video game reviews|VG reviews)/.test(text));
  const start = Number(question.get("geicontinue") ?? 0);
  const part = listed.slice(start, start + Math.min(most, Number(question.get("geilimit"))));
  if (!question.has("ppcontinue")) {
    return { pages: part.map(({ id, title, revision }) => ({ pageid: id, ns: 0, title, lastrevid: revision })), next: { geicontinue: String(start), ppcontinue: "1" } };
  }
  const after = start + part.length;
  return {
    pages: part.map(({ id, title, item }) => ({ pageid: id, ns: 0, title, ...(item ? { pageprops: { wikibase_item: item } } : {}) })),
    ...(after < listed.length ? { next: { geicontinue: String(after) } } : {}),
  };
}

/** The text of each article that was asked for. The ones that don't fit come without a text at first. */
function texts(articles: MadeUpArticle[], question: URLSearchParams, most: number): Answer {
  const asked = (question.get("pageids") ?? "").split("|").map(Number);
  const start = Number(question.get("rvcontinue") ?? 0);
  const pages = asked.map((id, place): Page => {
    const article = articles.find((entry) => entry.id === id);
    if (!article) return { pageid: id, missing: true };
    const isSent = place >= start && place < start + most;
    return {
      pageid: id, ns: 0, title: article.title,
      ...(isSent ? { revisions: [{ revid: article.revision, slots: { main: { contentmodel: "wikitext", content: article.text } } }] } : {}),
    };
  });
  return { pages, ...(start + most < asked.length ? { next: { rvcontinue: String(start + most) } } : {}) };
}
