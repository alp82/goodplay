import { both, LANGUAGE, ROOT } from "../language.ts";

/** The mails that GoodPlay writes, in the language of the page that asked for them. Each says one thing and has at most one button. */
export interface Letter {
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface Content {
  subject: string;
  title: string;
  lines: string[];
  button?: { label: string; address: string };
  /** What somebody has to know who didn't ask for this. */
  small: string;
}

/** The ways that somebody has used so far, in the words of the page. */
const NAMES: Record<string, string> = { google: "Google", steam: "Steam", discord: "Discord" };
const listed = (ways: string[]) => new Intl.ListFormat(LANGUAGE, { type: "disjunction" }).format(ways.flatMap((way) => NAMES[way] ?? []));

const ONCE = both("The link works once, and for half an hour.", "Der Link gilt eine halbe Stunde lang und nur einmal.");

/** For a link that signs somebody in. `ways` is null for an address that has no account yet. */
export function linkLetter(to: string, address: string, { ways, withPassword }: { ways: string[] | null; withPassword: boolean }): Letter {
  if (ways === null) {
    return write(to, {
      subject: both("Welcome to GoodPlay", "Willkommen bei GoodPlay"),
      title: both("Welcome to GoodPlay", "Willkommen bei GoodPlay"),
      lines: [both("One click, and your games are on every device.", "Ein Klick, und deine Spiele sind auf jedem Gerät.")],
      button: { label: both("Create my account", "Konto anlegen"), address },
      small: `${ONCE} ${both("If you didn’t ask for an account, do nothing: without the click there is none.", "Wenn du kein Konto wolltest, brauchst du nichts zu tun: Ohne den Klick gibt es keins.")}`,
    });
  }
  const others = listed(ways);
  return write(to, {
    subject: both("Your link to GoodPlay", "Dein Link zu GoodPlay"),
    title: withPassword ? both("You have an account already", "Du hast schon ein Konto") : both("Welcome back", "Schön, dass du wieder da bist"),
    lines: [others ? both(`This opens the account that you use with ${others}.`, `Damit kommst du in das Konto, das du mit ${others} nutzt.`) : both("This opens your account.", "Damit kommst du in dein Konto.")],
    button: { label: both("Sign in", "Anmelden"), address },
    small: `${ONCE} ${both("If you didn’t ask for it, do nothing. Nobody can sign in without it.", "Wenn du ihn nicht wolltest, brauchst du nichts zu tun. Ohne ihn kann sich niemand anmelden.")}`,
  });
}

/** For choosing a new password, or a first one. */
export function passwordLetter(to: string, address: string, { isKnown }: { isKnown: boolean }): Letter {
  return write(to, {
    subject: both("Choose a password for GoodPlay", "Dein Passwort für GoodPlay"),
    title: both("Choose a password", "Passwort festlegen"),
    lines: [isKnown ? both("You will be signed out everywhere else.", "Überall sonst wirst du abgemeldet.") : both("This address has no account yet. With a password it gets one.", "Zu dieser Adresse gibt es noch kein Konto. Mit einem Passwort bekommt sie eins.")],
    button: { label: both("Choose a password", "Passwort festlegen"), address },
    small: `${ONCE} ${both("If you didn’t ask for it, do nothing: everything stays as it is.", "Wenn du ihn nicht wolltest, brauchst du nichts zu tun: Alles bleibt, wie es ist.")}`,
  });
}

/** For adding an address to an account that has none. */
export function addressLetter(to: string, address: string): Letter {
  return write(to, {
    subject: both("Add this address to GoodPlay", "Diese Adresse bei GoodPlay hinzufügen"),
    title: both("Is this your address?", "Ist das deine Adresse?"),
    lines: [both("With it you also get into your account by mail.", "Damit kommst du auch per Mail in dein Konto.")],
    button: { label: both("Add this address", "Adresse hinzufügen"), address },
    small: `${ONCE} ${both("If you didn’t ask for it, do nothing: it won’t be added.", "Wenn du das nicht wolltest, brauchst du nichts zu tun: Sie wird nicht hinzugefügt.")}`,
  });
}

/** After a password was changed, so that nobody can do it unnoticed. */
export function changedLetter(to: string, home: string): Letter {
  return write(to, {
    subject: both("Your password was changed", "Dein Passwort wurde geändert"),
    title: both("Your password was changed", "Dein Passwort wurde geändert"),
    lines: [both("All other devices are signed out.", "Alle anderen Geräte sind abgemeldet.")],
    button: { label: both("It wasn’t me", "Das war ich nicht"), address: `${home}${ROOT}/sign-in?forgot` },
    small: both("If it was you, there is nothing to do.", "Wenn du das warst, brauchst du nichts zu tun."),
  });
}

/** After Google, Steam or Discord was connected, so that nobody can add a way of their own unnoticed. */
export function connectedLetter(to: string, way: string, home: string): Letter {
  return write(to, {
    subject: both(`${NAMES[way]} was connected`, `${NAMES[way]} wurde verbunden`),
    title: both(`${NAMES[way]} was connected`, `${NAMES[way]} wurde verbunden`),
    lines: [both("It opens your account from now on.", "Damit kommst du ab jetzt in dein Konto.")],
    button: { label: both("It wasn’t me", "Das war ich nicht"), address: `${home}${ROOT}/account?mail` },
    small: both("If it was you, there is nothing to do.", "Wenn du das warst, brauchst du nichts zu tun."),
  });
}

function write(to: string, { subject, title, lines, button, small }: Content): Letter {
  return {
    to, subject,
    text: [title, ...lines, ...(button ? [`${button.label}:\n${button.address}`] : []), small, "GoodPlay"].join("\n\n"),
    html: page(subject, title, lines, button, small),
  };
}

/** Mail programs know tables and little else, so this is one, with its styles written on every part. */
function page(subject: string, title: string, lines: string[], button: Content["button"], small: string): string {
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  return `<!doctype html>
<html lang="${LANGUAGE}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="dark">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;background:#17111f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#17111f">
<tr><td align="center" style="padding:48px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td style="${font};font-size:20px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;padding-bottom:40px"><span style="color:#8db8ff">(</span><span style="color:#ffffff">&#9654;&#65038;</span><span style="color:#ffb43f">)</span>&nbsp;GoodPlay</td></tr>
<tr><td style="${font};font-size:32px;line-height:36px;font-weight:800;letter-spacing:-1px;color:#ffffff;padding-bottom:14px">${escape(title)}</td></tr>
${lines.map((line) => `<tr><td style="${font};font-size:17px;line-height:26px;color:#cbc2d6;padding-bottom:28px">${escape(line)}</td></tr>`).join("\n")}
${button ? `<tr><td style="padding-bottom:36px"><a href="${escape(button.address)}" style="${font};display:inline-block;padding:15px 28px;border-radius:26px;background:#ffffff;color:#17111f;font-size:17px;font-weight:700;text-decoration:none">${escape(button.label)}</a></td></tr>` : ""}
<tr><td style="${font};font-size:14px;line-height:21px;color:#a99fb6;border-top:1px solid #3a2f49;padding-top:20px">${escape(small)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
