/** The mails that Goodplay writes. Each says one thing and has at most one button. */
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
const listed = (ways: string[]) => new Intl.ListFormat("en", { type: "disjunction" }).format(ways.flatMap((way) => NAMES[way] ?? []));

const ONCE = "The link works once, and for half an hour.";

/** For a link that signs somebody in. `ways` is null for an address that has no account yet. */
export function linkLetter(to: string, address: string, { ways, withPassword }: { ways: string[] | null; withPassword: boolean }): Letter {
  if (ways === null) {
    return write(to, {
      subject: "Welcome to Goodplay",
      title: "Welcome to Goodplay",
      lines: ["One click, and your games are on every device where you sign in."],
      button: { label: "Create my account", address },
      small: `${ONCE} If you didn’t ask for an account, do nothing: without the click there is none.`,
    });
  }
  const others = listed(ways);
  return write(to, {
    subject: "Your link to Goodplay",
    title: withPassword ? "You have an account already" : "Welcome back",
    lines: [others ? `This opens the account that you use with ${others}.` : "This opens your account."],
    button: { label: "Sign in", address },
    small: `${ONCE} If you didn’t ask for it, do nothing. Nobody can sign in without it.`,
  });
}

/** For choosing a new password, or a first one. */
export function passwordLetter(to: string, address: string, { isKnown }: { isKnown: boolean }): Letter {
  return write(to, {
    subject: "Choose a password for Goodplay",
    title: "Choose a password",
    lines: [isKnown ? "You will be signed out everywhere else." : "This address has no account yet. With a password it gets one."],
    button: { label: "Choose a password", address },
    small: `${ONCE} If you didn’t ask for it, do nothing: everything stays as it is.`,
  });
}

/** For adding an address to an account that has none. */
export function addressLetter(to: string, address: string): Letter {
  return write(to, {
    subject: "Add this address to Goodplay",
    title: "Is this your address?",
    lines: ["With it you also get into your account by mail."],
    button: { label: "Add this address", address },
    small: `${ONCE} If you didn’t ask for it, do nothing: it won’t be added.`,
  });
}

/** After a password was changed, so that nobody can do it unnoticed. */
export function changedLetter(to: string, home: string): Letter {
  return write(to, {
    subject: "Your password was changed",
    title: "Your password was changed",
    lines: ["All other devices are signed out."],
    button: { label: "It wasn’t me", address: `${home}/sign-in?forgot` },
    small: "If it was you, there is nothing to do.",
  });
}

/** After Google, Steam or Discord was connected, so that nobody can add a way of their own unnoticed. */
export function connectedLetter(to: string, way: string, home: string): Letter {
  return write(to, {
    subject: `${NAMES[way]} was connected`,
    title: `${NAMES[way]} was connected`,
    lines: [`It opens your account from now on.`],
    button: { label: "It wasn’t me", address: `${home}/account` },
    small: "If it was you, there is nothing to do.",
  });
}

function write(to: string, { subject, title, lines, button, small }: Content): Letter {
  return {
    to, subject,
    text: [title, ...lines, ...(button ? [`${button.label}:\n${button.address}`] : []), small, "Goodplay"].join("\n\n"),
    html: page(subject, title, lines, button, small),
  };
}

/** Mail programs know tables and little else, so this is one, with its styles written on every part. */
function page(subject: string, title: string, lines: string[], button: Content["button"], small: string): string {
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  return `<!doctype html>
<html lang="en">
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
<tr><td style="${font};font-size:20px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;padding-bottom:40px"><span style="color:#8db8ff">(</span><span style="color:#ffffff">&#9654;&#65038;</span><span style="color:#ffb43f">)</span>&nbsp;Goodplay</td></tr>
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
