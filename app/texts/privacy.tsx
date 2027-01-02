import type { ReactNode } from "react";
import type { Owner } from "../../core/config.ts";
import { both } from "../../core/language.ts";

/** "Contact and privacy". What it says about what is stored follows the code, in both languages. */
export const title = both("Contact and privacy", "Impressum und Datenschutz");
export const is = both("Who runs GoodPlay, and what it stores about you.", "Wer GoodPlay betreibt und was es über dich speichert.");
export const whoRuns = both("Who runs GoodPlay", "Wer GoodPlay betreibt");
export const responsible = both(
  "They are responsible for everything on this page. GoodPlay sells no ads or products, and doesn't follow anybody to other sites.",
  "Diese Person ist für alles auf dieser Seite verantwortlich. GoodPlay verkauft weder Werbung noch Produkte und verfolgt niemanden auf andere Seiten.",
);

type Said = Pick<Owner, "hostedBy" | "mailedBy" | "backupsAt">;
/** A heading with what stands below it: a sentence, a list, and more sentences. */
export interface Section { title: string; first?: string; list?: string[]; text?: string[] }

export const sections: (owner: Said) => Section[] = both(({ mailedBy }: Said): Section[] => [
  { title: "Without an account", text: [
    "Your opinions and progress stay in this browser until you undo them or clear its data. Clearing it also removes old catalog lists. Our server suggests games from your list and forgets it with the answer.",
    "This browser remembers your last sign-in method, whether we offered you an account, and your best round of “Which game is it?”. The tab keeps your rounds and scroll position until closed. A cookie keeps app connection requests for 30 minutes. Another one keeps the language that you choose at the top of a page for a year. Until then pages open in the language that your browser asks for.",
    "Your computer choice stays in your browser until you press “Forget computer” or clear its data. To estimate which games will run, our server gets three numbers for your graphics card, processor and memory. It forgets them with the answer.",
  ] },
  { title: "Your custom lists", text: [
    "Drafts are private. This browser saves your lists. Signing in syncs them to your account. You can export or delete them. Exports include old notes. Public lists never do.",
    "You can publish a list with a title and 1 to 1,000 games. Anyone can find it on game pages, in public lists or by link and see its title, design, tier names, games in order and saved edits. We show no account details. Leave personal information out.",
    "Older lists stay private or link-only until you publish them. Unpublishing or deleting the list or account removes the list and picture here. Others may keep copies. We filter offensive words. Reports send us the link. Three counted reports hide the list pending review.",
  ] },
  { title: "From Steam", text: [
    "Each press of “Connect Steam” reads your visible games and hours once. We discard Steam’s reply. For played games we match, we save the game, hours and import date in this browser and, if signed in, your account. Connected apps can’t see this import.",
    "In “Your games”, open the menu beside the import date and choose “Remove Steam games”. This clears the import from this browser and, if signed in, your account. Disconnecting Steam also clears the import. Your ratings stay. Signing out clears this browser’s copy. Other browsers update on your next visit there.",
    "An import cookie lasts up to five minutes. The tab remembers which visit began the import until you return or close it.",
  ] },
  { title: "With an account", first: "To provide your account we store the following under article 6(1)(b) of the GDPR.", list: [
    "Your mail address, if any. Steam gives none. We use only confirmed addresses from Discord.",
    "Your Google, Discord or Steam number or your password in unreadable form.",
    "Your Steam import, opinions, games you want to play, are playing, finished or stopped, and corrections, each with its date. We mark removals for 90 days to update your other devices.",
    "Connected apps and their permissions. You can undo app changes for 24 hours. We delete expired history every ten minutes. Disconnecting ends access immediately. The app’s privacy policy covers copies it received.",
    "When you joined and the numbers of accounts merged with yours.",
    "Each signed-in browser and its sign-in method, until 90 days after your last visit.",
    ...(mailedBy ? ["Links that we sent you, in a form that nobody can read. They end after 30 minutes."] : []),
  ], text: [
    "We keep no name, photo, network address or browser type. A cookie keeps you signed in for 90 days. Two more last minutes during sign-in.",
    "Deleting your account removes all this immediately. Backups can contain app permissions and undo history. We clear both before restoring service. Backup copies expire within 30 days.",
  ] },
  { title: "What our server notes", text: [
    "We log time, page, success, duration and a random request number. We omit your address and search terms.",
    "We use your network address to reply and limit requests. To protect the site and accounts under article 6(1)(f) of the GDPR, we count Steam imports, list syncs, new links and reports by network, and sign-in attempts by address. We also count reports per link and new links per account. The counts hide the addresses and apply for up to an hour. Import counts then expire from memory. We delete expired sign-in and list counts at the next sign-in or weekly cleanup.",
  ] },
], ({ mailedBy }): Section[] => [
  { title: "Ohne Konto", text: [
    "Deine Meinungen und Spielstände bleiben in diesem Browser, bis du sie zurücknimmst oder seine Daten löschst. Damit verschwinden auch alte Listen des Katalogs. Unser Server schlägt dir Spiele zu deiner Liste vor und vergisst sie mit der Antwort.",
    "Dieser Browser merkt sich, wie du dich zuletzt angemeldet hast, ob wir dir ein Konto angeboten haben, und deine beste Runde von „Welches Spiel ist das?“. Der Tab behält deine Runden und wie weit du gescrollt hast, bis du ihn schließt. Ein Cookie behält Anfragen von Apps 30 Minuten lang. Ein weiteres behält ein Jahr lang die Sprache, die du oben auf einer Seite wählst. Bis dahin öffnen sich die Seiten in der Sprache, die dein Browser verlangt.",
    "Die Wahl deines Computers bleibt in deinem Browser, bis du „Computer vergessen“ drückst oder seine Daten löschst. Um zu schätzen, welche Spiele laufen, bekommt unser Server drei Zahlen zu Grafikkarte, Prozessor und Arbeitsspeicher. Er vergisst sie mit der Antwort.",
  ] },
  { title: "Deine eigenen Listen", text: [
    "Entwürfe sind privat. Dieser Browser speichert deine Listen. Bei der Anmeldung gleichen wir sie mit deinem Konto ab. Du kannst sie exportieren oder löschen. Frühere Notizen bleiben privat und im Export erhalten.",
    "Du kannst Listen mit Titel und 1 bis 1.000 Spielen veröffentlichen. Alle sehen dann Titel, Ansicht, Stufen, Reihenfolge und gespeicherte Änderungen. Die Liste ist über Spielseiten, öffentliche Listen und per Link erreichbar. Wir zeigen keine Kontodaten. Lass persönliche Angaben weg.",
    "Ältere Listen bleiben bis zur Veröffentlichung privat oder nur per Link sichtbar. Ziehst du die Liste zurück oder löschst sie oder dein Konto, verschwinden Liste und Bild hier. Andere können Kopien behalten. Wir filtern beleidigende Wörter. Meldungen schicken uns den Link. Nach drei gezählten Meldungen bleibt die Liste bis zur Prüfung verborgen.",
  ] },
  { title: "Von Steam", text: [
    "Mit jedem Druck auf „Steam verbinden“ lesen wir einmal deine sichtbaren Spiele und Stunden. Die Antwort von Steam verwerfen wir. Zu gespielten Spielen, die wir kennen, speichern wir das Spiel, die Stunden und das Datum in diesem Browser und, wenn du angemeldet bist, in deinem Konto. Verbundene Apps sehen davon nichts.",
    "Öffne in „Deine Spiele“ das Menü neben dem Importdatum und wähle „Steam-Spiele entfernen“. Das löscht den Import aus diesem Browser und, wenn du angemeldet bist, aus deinem Konto. Wenn du Steam trennst, wird der Import ebenfalls gelöscht. Deine Bewertungen bleiben. Beim Abmelden verschwindet die Kopie in diesem Browser. Andere Browser ziehen nach, wenn du sie das nächste Mal benutzt.",
    "Ein Cookie für den Import hält höchstens fünf Minuten. Der Tab merkt sich, bei welchem Besuch der Import begonnen hat, bis du zurückkommst oder ihn schließt.",
  ] },
  { title: "Mit Konto", first: "Für dein Konto speichern wir nach Art. 6 Abs. 1 lit. b DSGVO Folgendes.", list: [
    "Deine E-Mail-Adresse, falls es eine gibt. Steam nennt keine. Von Discord nehmen wir nur bestätigte Adressen.",
    "Deine Nummer bei Google, Discord oder Steam oder dein Passwort in unlesbarer Form.",
    "Deinen Import von Steam, deine Meinungen, Spiele, die du spielen willst, gerade spielst, durchgespielt oder weggelegt hast, und Korrekturen, jeweils mit Datum. Entferntes merken wir uns 90 Tage lang, damit deine anderen Geräte davon erfahren.",
    "Verbundene Apps und was sie dürfen. Änderungen durch Apps kannst du 24 Stunden lang rückgängig machen. Abgelaufenes löschen wir alle zehn Minuten. Nach dem Trennen endet der Zugriff sofort. Für Kopien, die eine App bekommen hat, gilt ihre eigene Datenschutzerklärung.",
    "Wann du dazugekommen bist und die Nummern von Konten, die mit deinem verbunden wurden.",
    "Jeden angemeldeten Browser und wie du dich dort angemeldet hast, bis 90 Tage nach deinem letzten Besuch.",
    ...(mailedBy ? ["Links, die wir dir geschickt haben, in einer Form, die niemand lesen kann. Sie enden nach 30 Minuten."] : []),
  ], text: [
    "Wir speichern keinen Namen, kein Foto, keine Netzwerkadresse und keinen Browsertyp. Ein Cookie hält dich 90 Tage lang angemeldet. Zwei weitere halten während der Anmeldung nur Minuten.",
    "Löschst du dein Konto, ist all das sofort weg. Backups können die Rechte von Apps und den Verlauf zum Rückgängigmachen enthalten. Beides löschen wir, bevor wir den Dienst wiederherstellen. Kopien der Backups laufen nach höchstens 30 Tagen ab.",
  ] },
  { title: "Was unser Server notiert", text: [
    "Wir notieren Zeit, Seite, Erfolg, Dauer und eine zufällige Anfragenummer. Deine Adresse und deine Suchbegriffe lassen wir weg.",
    "Deine Netzwerkadresse brauchen wir, um dir zu antworten und Anfragen zu begrenzen. Um die Seite und die Konten zu schützen (Art. 6 Abs. 1 lit. f DSGVO), zählen wir Importe von Steam, Listenabgleiche, neue Links und Meldungen je Netzwerk sowie Anmeldeversuche je Adresse. Wir zählen auch Meldungen je Link und neue Links je Konto. In den Zählern sind die Adressen unkenntlich, und sie gelten höchstens eine Stunde. Die für Importe verschwinden danach aus dem Speicher. Abgelaufene Zähler für Anmeldungen und Listen löschen wir bei der nächsten Anmeldung oder beim wöchentlichen Aufräumen.",
  ] },
]);

export const counting: Section & { text: string[] } = both({
  title: "How we count visits",
  first: "We want to know which pages and features people use, and whether they come back. So your browser tells a second server of our own, which runs a program called Rybbit:",
  list: [
    "The page and its title, and the site or page that led you to GoodPlay. If that link had a note in it about where it stood, that too. What you search for, filter by or wish for is part of that. Private list links and sign-in links are cut off before anything is sent.",
    "What you use: opening a game, saving a rating, searching, creating or publishing a list, opening Atlas or “For you”, playing a video, changing the language, signing in, or following a link to another site. What you think of a game is never in it.",
    "Your internal account number while you are signed in, never your name, mail address or password.",
    "How fast the page loaded and reacted in your browser.",
    "Your language, the size of your screen, and signs that a program is visiting and not a person.",
  ],
  text: [
    "Nothing is stored in your browser for this. Deleting your account doesn’t delete these visits. Their number then leads to no account any more.",
    "That server also sees your network address and which browser and system you use. From the address it works out roughly where you are. From the address and the browser it makes a number, so that several visits count as one visitor, on later days too. We do that to see what is used and who returns (article 6(1)(f) of the GDPR).",
  ],
}, {
  title: "Wie wir Besuche zählen",
  first: "Wir möchten wissen, welche Seiten und Funktionen genutzt werden und ob Leute wiederkommen. Darum meldet dein Browser einem zweiten eigenen Server, auf dem das Programm Rybbit läuft:",
  list: [
    "Die Seite und ihren Titel und die Website oder Seite, die dich zu GoodPlay geführt hat. Stand in dem Link ein Hinweis, wo er stand, dann auch den. Wonach du suchst, filterst oder was du dir wünschst, gehört dazu. Private Listenlinks und Anmeldelinks werden vor dem Senden abgeschnitten.",
    "Was du nutzt: ein Spiel öffnen, eine Bewertung speichern, suchen, eine Liste anlegen oder veröffentlichen, Atlas oder „Für dich“ öffnen, ein Video abspielen, die Sprache wechseln, dich anmelden oder einem Link zu einer anderen Website folgen. Was du von einem Spiel hältst, ist nie dabei.",
    "Deine interne Kontonummer, solange du angemeldet bist, niemals deinen Namen, deine E-Mail-Adresse oder dein Passwort.",
    "Wie schnell die Seite in deinem Browser geladen und reagiert hat.",
    "Deine Sprache, die Größe deines Bildschirms und Anzeichen dafür, dass ein Programm die Seite besucht und kein Mensch.",
  ],
  text: [
    "In deinem Browser wird dafür nichts gespeichert. Löschst du dein Konto, bleiben diese Besuche. Ihre Nummer führt dann zu keinem Konto mehr.",
    "Dieser Server sieht auch deine Netzwerkadresse und welchen Browser und welches System du benutzt. Aus der Adresse leitet er grob ab, wo du bist. Aus der Adresse und dem Browser macht er eine Nummer, damit mehrere Besuche als ein Besucher zählen, auch an späteren Tagen. Das tun wir, um zu sehen, was benutzt wird und wer wiederkommt (Art. 6 Abs. 1 lit. f DSGVO).",
  ],
});

export const errorReports: Section = both({
  title: "When something breaks",
  text: [
    "When something breaks on the server or in your browser, we send an error report to our own error server (errors.alperortac.com) so we can fix it (article 6(1)(f) of the GDPR). It holds the error message, code location, page address with what you searched for, which pages and buttons you used just before, browser details, request number and, while you are signed in, your internal account number.",
    "What you think of a game is never in it. Passwords, sign-in links, private list links, cookies and mail addresses are removed before it is sent. Reports expire after 90 days, also when you delete your account.",
  ],
}, {
  title: "Wenn etwas fehlschlägt",
  text: [
    "Wenn auf dem Server oder in deinem Browser etwas fehlschlägt, schicken wir einen Fehlerbericht an unseren eigenen Fehlerserver (errors.alperortac.com), damit wir den Fehler beheben können (Art. 6 Abs. 1 lit. f DSGVO). Darin stehen Fehlermeldung, Codestelle, die Adresse der Seite mit deinen Suchbegriffen, welche Seiten und Knöpfe du kurz davor benutzt hast, Browserangaben, Anfragenummer und, solange du angemeldet bist, deine interne Kontonummer.",
    "Was du von einem Spiel hältst, ist nie dabei. Passwörter, Anmeldelinks, private Listenlinks, Cookies und E-Mail-Adressen entfernen wir vor dem Senden. Berichte werden nach 90 Tagen gelöscht, auch wenn du dein Konto löschst.",
  ],
});

export const whoElse = both("Who else learns something", "Wer sonst noch etwas erfährt");
export const others: (owner: Said, isCounted: boolean, sendsErrors: boolean) => string[] = both(({ hostedBy, mailedBy, backupsAt }: Said, isCounted: boolean, sendsErrors: boolean): string[] => [
  ...(isCounted ? ["a.alperortac.com: our own second server, which counts visits."] : []),
  ...(sendsErrors ? ["errors.alperortac.com: our own error server, which collects technical error reports."] : []),
  `${hostedBy}: our server is there.`,
  ...(mailedBy ? [`${mailedBy}: sends our mails, and so learns your address and what we write to you. Only if you sign in by mail.`] : []),
  "Google, Discord or Steam, all in the USA: when you sign in with them or import your Steam games. They learn that you use GoodPlay, and never what you say about games.",
  ...(backupsAt ? [`${backupsAt}: keeps our backups, in a place that isn't public. All that we store about an account is in them.`] : []),
], ({ hostedBy, mailedBy, backupsAt }, isCounted, sendsErrors): string[] => [
  ...(isCounted ? ["a.alperortac.com: unser eigener zweiter Server, der Besuche zählt."] : []),
  ...(sendsErrors ? ["errors.alperortac.com: unser eigener Fehlerserver, der technische Fehlerberichte sammelt."] : []),
  `${hostedBy}: Dort steht unser Server.`,
  ...(mailedBy ? [`${mailedBy}: verschickt unsere Mails und erfährt so deine Adresse und was wir dir schreiben. Nur wenn du dich per Mail anmeldest.`] : []),
  "Google, Discord oder Steam, alle in den USA: wenn du dich darüber anmeldest oder deine Steam-Spiele importierst. Sie erfahren, dass du GoodPlay benutzt, und nie, was du über Spiele sagst.",
  ...(backupsAt ? [`${backupsAt}: bewahrt unsere Backups auf, an einem Ort, der nicht öffentlich ist. Darin steckt alles, was wir zu einem Konto speichern.`] : []),
]);
export const pictures = both("We serve game pictures ourselves, so IGDB never sees who views them.", "Die Bilder der Spiele kommen von uns selbst. So sieht IGDB nie, wer sie anschaut.");
export const yourRights = both("Your rights", "Deine Rechte");
export const rights = both(
  (mail: ReactNode) => <>You can ask what we store about you, get a copy, have it corrected, limited or deleted, and object to its use. Write to {mail}. You can also complain to the data protection authority of the place where you live.</>,
  (mail) => <>Du kannst fragen, was wir über dich speichern, eine Kopie bekommen, es berichtigen, einschränken oder löschen lassen und der Nutzung widersprechen. Schreib an {mail}. Du kannst dich auch bei der Datenschutzbehörde deines Wohnorts beschweren.</>,
);

export const videos = both(
  <>We use YouTube API Services. Only when you press Play does your browser connect to YouTube (Google, USA). Google receives your IP address, browser details, the video you chose and our site’s address to provide and protect playback. It may use cookies or local storage and show non-personalized ads. We earn nothing from them. Close the player to stop sharing through it. By playing a video you agree to <a href="https://www.youtube.com/t/terms">YouTube’s terms</a>. See <a href="https://policies.google.com/privacy">Google’s privacy policy</a>.</>,
  <>Wir nutzen die YouTube-API-Dienste. Erst beim Abspielen verbindet sich dein Browser mit YouTube (Google, USA). Google erhält deine IP-Adresse, Angaben zum Browser, das gewählte Video und unsere Internetadresse, um das Video abzuspielen und Missbrauch zu verhindern. Google kann Cookies oder lokalen Speicher nutzen und nicht personalisierte Werbung zeigen. Wir verdienen daran nichts. Schließe den Player, um die Datenübertragung über ihn zu beenden. Mit dem Abspielen stimmst du den <a href="https://www.youtube.com/t/terms">Nutzungsbedingungen von YouTube</a> zu. Siehe auch die <a href="https://policies.google.com/privacy">Datenschutzerklärung von Google</a>.</>,
);
