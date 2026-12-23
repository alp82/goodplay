import { useRouteLoaderData } from "react-router";
import type { loader } from "../root.tsx";

interface PageHeadProps {
  title: string;
  description?: string;
  /** The address that search engines keep for this page. Null when they should keep none, as for one of endless mixes. */
  path: string | null;
}

/** What a page is called, in a tab, in a search engine and where somebody shares its link. The picture for that is in the root. */
export function PageHead({ title, description, path }: PageHeadProps) {
  const home = useRouteLoaderData<typeof loader>("root")?.home;
  const address = path !== null && home ? new URL(path, home).href : null;
  return (
    <>
      <title>{title.startsWith("Goodplay") ? title : `${title} - Goodplay`}</title>
      <meta property="og:title" content={title} />
      {description && <meta name="description" content={description} />}
      {description && <meta property="og:description" content={description} />}
      {path === null && <meta name="robots" content="noindex" />}
      {address && <link rel="canonical" href={address} />}
      {address && <meta property="og:url" content={address} />}
    </>
  );
}
