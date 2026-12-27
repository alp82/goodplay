import { type ComponentProps, lazy, Suspense } from "react";

const List = lazy(() => import("./results"));
/** Apart from lazy.tsx, which other pages import too. They would get the styles of Top games with it. */
export const Results = (props: ComponentProps<typeof import("./results").default>) => <Suspense fallback={null}><List {...props} /></Suspense>;
