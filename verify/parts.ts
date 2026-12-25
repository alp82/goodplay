export const BROWSERS = ["chromium", "firefox", "webkit"];
/** GitHub's computers are slow, so one never gets all looks of a browser. More shares make the check quicker, and .github/workflows/verify.yml names each. */
const SHARES = 2;

/** What one computer looks at, such as the first of two shares of all looks in Firefox. */
export interface Share {
  browser: string;
  number: number;
  of: number;
}

const shares = BROWSERS.flatMap((browser) => Array.from({ length: SHARES }, (_, at): [string, Share] => [`${browser}-${at + 1}`, { browser, number: at + 1, of: SHARES }]));

/** Everything, cut into parts that GitHub checks at the same time. `code` is all that needs no browser. */
export const PARTS = new Map<string, Share | null>([["code", null], ...shares]);
