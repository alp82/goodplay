import { KINDS, type Kind, type Question, SURFACES, type Surface, surfaceOf } from "./lists.ts";
import { type Measured, ofKind, total, type Total } from "./measure.ts";
import { changesSince, type Saved } from "./saved.ts";

const MOST_WORST = 12;
const MOST_CHANGED = 10;
/** Below this, somebody should look at the question. */
const BAD = 60;

const PARTS = ["open", "blind"] as const;
const inPart = (measured: Measured[], part: Question["part"]) => measured.filter(({ question }) => question.part === part);
export const onSurface = (measured: Measured[], surface: Surface): Measured[] => measured.filter(({ question }) => surfaceOf(question.kind) === surface);

const cells = ({ questions, first5, first12, wrong, unjudged }: Total) =>
  [`${questions}`, first5.toFixed(0), first12.toFixed(0), `${wrong.toFixed(0)}%`, `${unjudged.toFixed(0)}%`].map((text, index) => text.padStart(index === 0 ? 5 : 8)).join("");

/** Everything as lines of text. Of the blind questions it only says how they do together. */
export function report(measured: Measured[], saved: Saved | null): string[] {
  const head = ["count", "first 5", "first 12", "no fit", "unjudged"].map((text, index) => text.padStart(index === 0 ? 5 : 8)).join("").padEnd(38);
  const row = (name: string, own: Measured[]) => `${name.padEnd(24)}${PARTS.map((part) => cells(total(inPart(own, part))).padEnd(42)).join("")}`.trimEnd();
  const table = (Object.keys(SURFACES) as Surface[]).flatMap((surface) => {
    const own = onSurface(measured, surface);
    const kinds = (Object.keys(KINDS) as Kind[]).filter((kind) => surfaceOf(kind) === surface);
    return [row(SURFACES[surface], own), ...(kinds.length > 1 ? kinds.map((kind) => row(`  ${KINDS[kind]}`, ofKind(own, kind))) : [])];
  });
  return [
    `${"".padEnd(24)}${"open".padEnd(42)}blind`, `${"".padEnd(24)}${head}    ${head}`.trimEnd(), ...table,
    "First 5 and first 12: their grades beside those of the best that the judges know of, from 0 to 100. No fit: games that got a 0. Unjudged ones count neither way.",
    ...unsaid(measured), ...worst(inPart(measured, "open")), ...(saved ? changes(saved, measured) : []),
  ];
}

/** Sentences that the page doesn't offer, and questions that can't be measured. */
function unsaid(measured: Measured[]): string[] {
  const sentences = onSurface(measured, "feel");
  const left = sentences.filter((one) => one.left.length > 0);
  const empty = sentences.filter(({ shown }) => shown.length === 0);
  const silent = measured.filter(({ first12 }) => first12 === null);
  const words = inPart(left, "open").flatMap(({ question, left: own }) => `${question.id} ${own.join(" / ")}`);
  return [
    `${left.length} of ${sentences.length} sentences have words that nothing fits, so the page doesn't offer them as a whole. ${empty.length} bring up nothing at all.`,
    ...(words.length > 0 ? [`  Words that nothing fits, in open ones: ${words.join(", ")}`] : []),
    ...(silent.length > 0 ? [`${silent.length} questions say nothing, because too few of their games are judged or no known game answers them.`] : []),
  ];
}

function worst(open: Measured[]): string[] {
  const bad = open.flatMap(({ question, first12 }) => (first12 !== null && first12 < BAD ? [{ question, first12 }] : [])).toSorted((a, b) => a.first12 - b.first12);
  if (bad.length === 0) return [];
  return [`Open questions that do worst, of ${bad.length} below ${BAD}. \`npm run judged -- show <question>\` tells more:`, ...bad.slice(0, MOST_WORST).map(({ question, first12 }) => `  ${question.id.padEnd(9)} ${first12.toFixed(0).padStart(3)}  ${question.ask}`)];
}

function changes(saved: Saved, measured: Measured[]): string[] {
  const changed = changesSince(saved, measured);
  const then = (own: Measured[]) => own.flatMap(({ question }) => saved.questions[question.id]?.[1] ?? []);
  const mean = (values: number[]) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
  const totals = (Object.keys(SURFACES) as Surface[]).flatMap((surface) => PARTS.map((part) => {
    const own = inPart(onSurface(measured, surface), part);
    return `${SURFACES[surface].toLowerCase()}, ${part}: ${mean(then(own)).toFixed(0)}, now ${total(own).first12.toFixed(0)}`;
  }));
  const named = (list: typeof changed) => list.filter(({ measured: one }) => one.question.part === "open").slice(0, MOST_CHANGED).map(({ measured: one, before, after }) => `  ${one.question.id.padEnd(9)} ${before.toFixed(0).padStart(3)}, now ${after.toFixed(0).padStart(3)}  ${one.question.ask}`);
  const better = changed.filter(({ before, after }) => after > before);
  const worse = changed.filter(({ before, after }) => after < before);
  return [
    `Since ${saved.day}, with ${saved.games} games then. First 12 for ${totals.join("; ")}.`,
    `${better.length} questions got better, the open ones:`, ...named(better),
    `${worse.length} questions got worse, the open ones:`, ...named(worse),
  ];
}

/** One question with all its games. */
export function tell({ question, first5, first12, shown, missed, left }: Measured): string[] {
  if (question.part === "blind") return [`${question.id} is blind. Whoever looks at it uses it up: docs/judged.md says what to do then.`];
  const game = ({ slug, grade, reason }: { slug: string; grade: number | null; reason: string }) => `${grade ?? "?"}  ${slug}${reason ? `: ${reason}` : ""}`;
  const points = (value: number | null) => (value === null ? "-" : value.toFixed(0));
  return [
    `${question.id}, ${KINDS[question.kind].toLowerCase()}: ${question.ask}`, `First 5: ${points(first5)}. First 12: ${points(first12)}.`,
    ...(left.length > 0 ? [`Nothing fits: ${left.join(" / ")}`] : []),
    "Shown:", ...shown.map((one) => `  ${one.isJudged ? game(one) : `nobody has judged  ${one.slug}`}`),
    "Good ones that are missing:", ...missed.slice(0, 15).map((one) => `  ${game(one)}`),
  ];
}
