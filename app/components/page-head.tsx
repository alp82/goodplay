import { useRouteLoaderData } from "react-router";
import { useIsAsleep } from "../back/pages";
import type { loader } from "../root.tsx";

interface PageHeadProps {
  title: string;
  description?: string;
  /** The address that search engines keep for this page. Null when they should keep none, as for one of endless mixes. */
  path: string | null;
}

/** What a page is called, in a tab, in a search engine and where somebody shares its link. The server adds the picture in entry.server.tsx. */
export function PageHead({ title, description, path }: PageHeadProps) {
  const home = useRouteLoaderData<typeof loader>("root")?.home;
  const isAsleep = useIsAsleep();
  const address = path !== null && home ? new URL(path, home).href : null;
  if (isAsleep) return null;
  return (
    <>
      <title>{title.startsWith("GoodPlay") ? title : `${title} - GoodPlay`}</title>
      <meta property="og:title" content={title} />
      {description && <meta name="description" content={description} />}
      {description && <meta property="og:description" content={description} />}
      {path === null && <meta name="robots" content="noindex" />}
      {address && <link rel="canonical" href={address} />}
      {address && <meta property="og:url" content={address} />}
    </>
  );
}
