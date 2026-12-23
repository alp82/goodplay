/** Where somebody goes who came to sign in and from nowhere in particular. */
const HOME = "/for-you";
const HERE = "http://here.invalid";

/** A page of Goodplay to go to after signing in. Anything else, such as another site, becomes the page with their games. */
export function pathWithin(to: string | null | undefined): string {
  if (!to?.startsWith("/") || to.length > 2000) return HOME;
  let address: URL;
  try {
    address = new URL(to, HERE);
  } catch {
    return HOME;
  }
  const path = `${address.pathname}${address.search}`;
  // "//elsewhere", "/\elsewhere" and their relatives all end up with another origin or a second slash.
  if (address.origin !== HERE || path.startsWith("//") || /^\/(sign-in|account\/)/.test(path)) return HOME;
  return path;
}
