import { data } from "react-router";
import { homeAddress, readOwner } from "../../core/config.ts";
import { PageHead } from "../components/page-head";
import { countsVisits } from "../visits.tsx";
import { errorsEnabled } from "../../core/errors.ts";
import type { Route } from "./+types/privacy";
import "../about.css";
import * as say from "../texts/privacy.tsx";

/** Only where somebody has said who they are. A page with gaps would be worse than none. */
export function loader() {
  const owner = readOwner();
  if (!owner) throw data(null, { status: 404 });
  const isCounted = countsVisits(homeAddress());
  return { owner, isCounted, sendsErrors: isCounted && errorsEnabled() };
}

/** What the law asks of a public site. It says what the code does, so a change to what is stored changes it too, in both languages of `app/texts/privacy.tsx`. docs/accounts.md has the tables. */
export default function Privacy({ loaderData: { owner, isCounted, sendsErrors } }: Route.ComponentProps) {
  const mail = <a href={`mailto:${owner.mail}`}>{owner.mail}</a>;
  return (
    <main id="content" className="about">
      <PageHead title={say.title} description={say.is} path="/privacy" />
      <h1>{say.title}</h1>
      <section>
        <h2>{say.whoRuns}</h2>
        <address>
          {[owner.name, ...owner.address].map((line) => (
            <span key={line}>{line}</span>
          ))}
          {mail}
        </address>
        <p>{say.responsible}</p>
      </section>
      {say.sections(owner).map((section) => <Section key={section.title} {...section} />)}
      {/* What app/visits.tsx lets out, and what Rybbit does with it. */}
      {isCounted && <Section {...say.counting} />}
      {/* core/errors.ts for the server, app/browser-errors.ts for the page. */}
      {sendsErrors && <Section {...say.errorReports} />}
      <section>
        <h2>{say.whoElse}</h2>
        <ul>
          {say.others(owner, isCounted, sendsErrors).map((one) => <li key={one}>{one}</li>)}
        </ul>
        <p>{say.pictures}</p>
        <p>{say.videos}</p>
      </section>
      <section>
        <h2>{say.yourRights}</h2>
        <p>{say.rights(mail)}</p>
      </section>
    </main>
  );
}

function Section({ title, first, list = [], text = [] }: say.Section) {
  return (
    <section>
      <h2>{title}</h2>
      {first && <p>{first}</p>}
      {list.length > 0 && <ul>{list.map((one) => <li key={one}>{one}</li>)}</ul>}
      {text.map((one) => <p key={one}>{one}</p>)}
    </section>
  );
}
