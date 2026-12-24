/** The start page: finding by feel before anybody asks for something. */
export const HOME = "/";
/** A search by feel, all of which stands behind the "?". Without one, this address leads to the start page. */
export const SEARCH = "/feel";

/** The start page, a search, and the words and groups of the planet are one page. The planet stays while somebody goes from one to the other. */
export const isByFeel = (pathname: string): boolean => pathname === HOME || pathname === SEARCH || pathname.startsWith(`${SEARCH}/`);

/** Whether somebody stays on their page when the address changes from one to the other. */
export const isSamePage = (one: string, other: string): boolean => one === other || (isByFeel(one) && isByFeel(other));
