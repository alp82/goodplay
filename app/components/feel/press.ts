import type { MouseEvent } from "react";

/** Whether a press on a link is meant for this page. With one of these keys it opens a new tab or window. */
export const staysHere = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
