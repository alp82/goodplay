/** Milliseconds until a part of the page that didn't come is asked for once more. */
const PAUSE = 1_000;

/**
 * For parts that `lazy` brings: what fails there ends the whole page. A browser breaks off what still loads as soon as somebody leaves,
 * a moment before the page is gone, and a network can stumble. So a part has failed only when it doesn't come the second time either.
 * Give it nothing but the import, as `late.ts` says.
 */
export const again = <T>(load: () => Promise<T>) => (): Promise<T> => load().catch(() => new Promise((then) => setTimeout(then, PAUSE)).then(load));
