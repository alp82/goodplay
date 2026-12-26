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
          What you think of games, and whether you want to play them, are playing them, have finished or stopped them, stays in your browser, until
          you take it back or clear the browser's data. If we replace the catalog, your old list stays on this device until you clear that data.
          To find games for you, the page sends it to our server. The server forgets it with the answer.
        </p>
        <p>
          Your browser also remembers how you signed in last, that it has offered you an account once, and the fewest cards you
          needed in “Which game is it?”. Until the tab is closed it remembers how far you had scrolled, and the rounds you
          played.
        </p>
        <p>
          “Connect Steam” reads your visible games and hours once. A cookie lasts up to five minutes. This tab remembers which visit started the trip until you return or close it.
          We discard Steam’s reply. For each played game we find here, “From Steam” keeps the game, hours and import date
          in this browser and, if you sign in, in your account. The server and backup locations are listed below.
        </p>
        <p>
          Choose “Connect Steam” again to update them. “Remove Steam games” or disconnecting Steam deletes them.
          What you said about games stays. Signing out clears this browser’s copy.
        </p>
      </section>
      <section>
        <h2>With an account</h2>
        <p>We store what the account needs, because you asked for one (article 6(1)(b) of the GDPR):</p>
        <ul>
          <li>Your mail address. Steam gives us none, and Discord only one that you have confirmed there.</li>
          <li>Your number at Google, Discord or Steam, or your password in a form that nobody can read.</li>
          <li>What you think of games, whether you want to play them, are playing them, have finished or stopped them, and what you corrected, each with its time. What you take back leaves a mark for 90 days, so that your other devices hear of it.</li>
          <li>Games you import from Steam, their hours and when you imported them.</li>
          <li>When the account began, and the numbers of accounts that were joined with it.</li>
          <li>One entry for each browser that is signed in, and how it came in. It ends 90 days after your last visit.</li>
          {owner.mailedBy && <li>Links that we sent you, in a form that nobody can read. They end after 30 minutes.</li>}
        </ul>
        <p>
          With the account we don't store your name, your picture, your network address or which browser you use. A cookie keeps you signed in for
          90 days. Two others last for minutes, while you sign in.
        </p>
        <p>
          Deleting your account on its page deletes all of this at once. Copies in backups are deleted within 30 days.
        </p>
      </section>
      <section>
        <h2>What our server notes</h2>
        <p>
          Our page log records the time, the page, whether it worked and how long it took. It leaves out your address and search terms.
        </p>
        <p>
          Your network address is used to answer you, and to notice when one place asks far too much. When you import Steam games, we count requests by network in a form that hides the address. These counts stay in memory for at most an hour.
          When you sign in we also count tries for each address, in a form that nobody can read. They count for an hour at most and are
          deleted at the next sign-in or during weekly cleanup. We do that to keep the site running and your account yours (article 6(1)(f) of the GDPR).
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
        <p>Nobody else gets anything. Covers and pictures of games come from our own server, too, so IGDB doesn't learn who looks at them.</p>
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
