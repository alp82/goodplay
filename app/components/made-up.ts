import { useRouteLoaderData } from "react-router";
import type { loader } from "../root";

/** Whether everything on the page is invented. Scores say so wherever they appear. */
export const useMadeUp = (): boolean => useRouteLoaderData<typeof loader>("root")?.madeUp ?? false;
