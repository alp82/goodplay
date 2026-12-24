/** Who a picture is fetched for: somebody who looks at a page, or our own planet and folder, which can wait. */
export type For = "visitor" | "ourselves";

/** How it went: it came at once, only when IGDB was asked again, or not at all. */
type Went = "came" | "late" | "failed";

const nothing = () => ({ visitor: { came: 0, late: 0, failed: 0 }, ourselves: { came: 0, late: 0, failed: 0 }, turnedAway: 0 });

/** Counts how many pictures didn't come. It knows only how many, and never which ones or who wanted them. */
export class Tally {
  #now = nothing();

  note(who: For, went: Went): void {
    this.#now[who][went] += 1;
  }

  /** Too many wanted pictures at once, or theirs took too long. */
  noteTurnedAway(): void {
    this.#now.turnedAway += 1;
  }

  /** What went wrong since the last time, as a line for the log, or null when nothing did. */
  take(): string | null {
    const { visitor, ourselves, turnedAway } = this.#now;
    this.#now = nothing();
    if (visitor.failed + visitor.late + ourselves.failed + turnedAway === 0) return null;
    const says = [`${visitor.failed} of ${visitor.came + visitor.late + visitor.failed} new ones for visitors didn't come from IGDB, and ${visitor.late} only when it was asked again`];
    if (turnedAway > 0) says.push(`${turnedAway} waited too long here`);
    if (ourselves.failed > 0) says.push(`${ourselves.failed} of ${ourselves.came + ourselves.late + ourselves.failed} for the planet didn't come`);
    return `Pictures: ${says.join(". ")}.`;
  }
}
