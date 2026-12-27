import { data } from "react-router";
import { homeAddress, readOwner } from "../../core/config.ts";
import { PageHead } from "../components/page-head";
import { countsVisits } from "../visits.tsx";
import type { Route } from "./+types/privacy";
import "../about.css";

/** Only where somebody has said who they are. A page with gaps would be worse than none. */
export function loader() {
  const owner = readOwner();
  if (!owner) throw data(null, { status: 404 });
  return { owner, isCounted: countsVisits(homeAddress()) };
}

/** What the law asks of a public site. It says what the code does, so a change to what is stored changes it too. docs/accounts.md has the tables. */
export default function Privacy({ loaderData: { owner, isCounted } }: Route.ComponentProps) {
  return (
    <main id="content" className="about">
      <PageHead title="Contact and privacy" description="Who runs GoodPlay, and what it stores about you." path="/privacy" />
      <h1>Contact and privacy</h1>
      <section>
        <h2>Who runs GoodPlay</h2>
        <address>
          {[owner.name, ...owner.address].map((line) => (
            <span key={line}>{line}</span>
          ))}
          <a href={`mailto:${owner.mail}`}>{owner.mail}</a>
        </address>
        <p>They are responsible for everything on this page. GoodPlay shows no ads, sells nothing, and doesn't follow anybody to other sites.</p>
      </section>
      <section>
        <h2>Without an account</h2>
        <p>
          Your opinions and progress stay in this browser until you take them back or clear its data.
          Clearing it also removes old lists after a catalog change. Our server uses your list to suggest games and forgets it with the answer.
        </p>
        <p>
          This browser remembers your last sign-in method, whether we offered you an account and your best round of “Which game is it?”.
          The tab keeps your rounds and scroll position until you close it. A cookie keeps an app connection request for 30 minutes.
        </p>
      </section>
      <section>
        <h2>From Steam</h2>
        <p>
          Each press of “Connect Steam” reads your visible games and hours once. We discard Steam’s reply.
          For played games we match, we save the game, hours and import date in this browser and, if signed in, your account.
          Connected apps can’t see this import.
        </p>
        <p>
          “Remove Steam games” or disconnecting Steam deletes the import from your account. Your opinions stay.
          Another browser keeps its copy until you open the site there again.
        </p>
        <p>
          Signing out clears that browser’s copy, except for games that your account hasn’t taken. They wait there, hidden, for your account alone.
          Removing or disconnecting elsewhere doesn’t reach them. They are deleted when somebody else signs in there, or at the first visit after 30 days.
        </p>
        <p>
          A cookie lasts up to five minutes. The tab remembers which visit began the import until you return or close it.
        </p>
      </section>
      <section>
        <h2>With an account</h2>
        <p>To provide your account we store the following under article 6(1)(b) of the GDPR.</p>
        <ul>
          <li>Your mail address, if any. Steam gives none. We use only confirmed addresses from Discord.</li>
          <li>Your Google, Discord or Steam number or your password in unreadable form.</li>
          <li>Your Steam import, opinions, games you want to play, are playing, finished or stopped, and corrections, each with its date. We mark removals for 90 days to update your other devices.</li>
          <li>Connected apps and their permissions. You can undo app changes for 24 hours. We delete expired history every ten minutes. Disconnecting ends access immediately. The app’s privacy policy covers copies it received.</li>
          <li>When you joined and the numbers of accounts merged with yours.</li>
          <li>Each signed-in browser and its sign-in method, until 90 days after your last visit.</li>
          {owner.mailedBy && <li>Links that we sent you, in a form that nobody can read. They end after 30 minutes.</li>}
        </ul>
        <p>
          We keep no name, photo, network address or browser type. A cookie keeps you signed in for 90 days. Two more last minutes during sign-in.
        </p>
        <p>
          Deleting your account removes all this immediately. Backups can contain app permissions and undo history.
          We clear both before restoring service. Backup copies expire within 30 days.
        </p>
      </section>
      <section>
        <h2>What our server notes</h2>
        <p>
          We log time, page, success and duration. We omit your address and search terms.
        </p>
        <p>
          We use your network address to reply and limit requests. To protect the site and accounts under article 6(1)(f) of the GDPR,
          we count Steam imports by network and sign-in attempts by address. The counts hide the addresses and apply for up to an hour.
          Import counts then expire from memory. We delete expired sign-in counts at the next sign-in or weekly cleanup.
        </p>
      </section>
      {isCounted && <Counting />}
      <section>
        <h2>Who else learns something</h2>
        <ul>
          {isCounted && <li>a.alperortac.com: our own second server, which counts visits.</li>}
          <li>{owner.hostedBy}: our server is there.</li>
          {owner.mailedBy && <li>{owner.mailedBy}: sends our mails, and so learns your address and what we write to you. Only if you sign in by mail.</li>}
          <li>Google, Discord or Steam, all in the USA: when you sign in with them or import your Steam games. They learn that you use GoodPlay, and never what you say about games.</li>
          {owner.backupsAt && <li>{owner.backupsAt}: keeps our backups, in a place that isn't public. All that we store about an account is in them.</li>}
        </ul>
        <p>We serve game pictures ourselves, so IGDB never sees who views them.</p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can ask what we store about you, get a copy, have it corrected, limited or deleted, and object to its use. Write to{" "}
          <a href={`mailto:${owner.mail}`}>{owner.mail}</a>. You can also complain to the data protection authority of the place where you live.
        </p>
      </section>
    </main>
  );
}

/** What app/visits.tsx lets out, and what Rybbit does with it. */
function Counting() {
  return (
    <section>
      <h2>How we count visits</h2>
      <p>
        We want to know which pages people open. So for each page your browser tells a second server of our own, which runs a
        program called Rybbit:
      </p>
      <ul>
        <li>The page and its title, and the site or page that led you to GoodPlay. If that link had a note in it about where it stood, that too.</li>
        <li>A link to another site, when you follow it.</li>
        <li>Your language, the size of your screen, and signs that a program is visiting and not a person.</li>
      </ul>
      <p>
        What you search for or wish for is cut off before anything is sent, and what you say about games is never in it. Nothing is stored in your browser for this.
      </p>
      <p>
        That server also sees your network address and which browser and system you use. From the address it works out roughly where you are. From
        the address and the browser it makes a number, so that several visits count as one visitor. We do that to see what is used (article 6(1)(f) of the GDPR).
      </p>
    </section>
  );
}
