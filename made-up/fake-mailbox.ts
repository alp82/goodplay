import { type AddressInfo, createServer, type Socket } from "node:net";

export interface MadeUpMail {
  to: string;
  subject: string;
  text: string;
}

export interface FakeMailbox {
  /** For `SMTP_URL`. */
  url: string;
  mails: MadeUpMail[];
  /** Refuses the next mails, as a mail service does that is out of order. */
  refuses: number;
  /** The newest mail to somebody. Waits a moment, because nobody waits for a mail to be sent. */
  newest(to: string, count?: number): Promise<MadeUpMail>;
  close(): Promise<void>;
}

/** A mail service that sends nothing on and keeps every mail in memory. */
export async function startFakeMailbox(): Promise<FakeMailbox> {
  const open = new Set<Socket>();
  const server = createServer((socket) => {
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => socket.destroy());
    let [waiting, isMail, to] = ["", false, ""];
    const say = (line: string) => socket.write(`${line}\r\n`);
    say("220 made-up mailbox");
    socket.setEncoding("utf8").on("data", (chunk: string) => {
      waiting += chunk;
      for (;;) {
        const end = isMail ? waiting.indexOf("\r\n.\r\n") : waiting.indexOf("\r\n");
        if (end < 0) return;
        const line = waiting.slice(0, end);
        waiting = waiting.slice(end + (isMail ? 5 : 2));
        if (isMail) {
          isMail = false;
          box.mails.push({ to, ...readMail(line) });
          say("250 kept");
        } else if (/^(EHLO|HELO)/i.test(line)) say("250 hello");
        else if (/^RCPT/i.test(line)) {
          to = /<(.*)>/.exec(line)?.[1] ?? "";
          say("250 fine");
        } else if (/^DATA/i.test(line)) {
          isMail = box.refuses === 0;
          if (box.refuses > 0) box.refuses -= 1;
          say(isMail ? "354 go on" : "451 out of order");
        } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
        else say("250 fine");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const box: FakeMailbox = {
    url: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`,
    mails: [],
    refuses: 0,
    async newest(to, count = 1) {
      for (let tries = 0; tries < 200; tries++) {
        const theirs = box.mails.filter((mail) => mail.to === to);
        if (theirs.length >= count) return theirs.at(-1)!;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error("No mail has come.");
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        for (const socket of open) socket.destroy();
      }),
  };
  return box;
}

/** The subject and the plain text of a mail that has both plain text and HTML. */
function readMail(raw: string): Pick<MadeUpMail, "subject" | "text"> {
  const lines = raw.replace(/\r\n\.\./g, "\r\n.").replace(/\r\n[ \t]+/g, " ");
  const subject = /^Subject: (.*)$/im.exec(lines)?.[1] ?? "";
  const part = /Content-Type: text\/plain[\s\S]*?\r\n\r\n([\s\S]*?)(\r\n--|$)/i.exec(raw);
  const encoding = /Content-Transfer-Encoding: (\S+)/i.exec(part?.[0] ?? "")?.[1]?.toLowerCase();
  const body = part?.[1] ?? "";
  const text = encoding === "base64" ? Buffer.from(body, "base64").toString() : encoding === "quoted-printable" ? readQuoted(body) : body;
  return { subject: subject.replace(/=\?UTF-8\?Q\?(.*?)\?=\s?/gi, (_, words: string) => readQuoted(words.replaceAll("_", " "))), text: text.replaceAll("\r\n", "\n") };
}

const readQuoted = (text: string) => Buffer.from(text.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16))), "latin1").toString();
