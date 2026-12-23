/** Lets a call through. The one that goes first after a break decides for all others. */
export interface Ticket {
  first: boolean;
}

const MANY_FAILURES = 5;
const SHORT_BREAK = 30_000;

/**
 * Stands before one account. While the account can't do more, nobody calls.
 * After a break one call goes first, and the others follow once it has worked.
 * It starts that way too, so ten calls never fail at once.
 */
export class Gate {
  /** Null while everybody may pass. */
  #opensAt: number | null = 0;
  #someoneIsFirst = false;
  #failures = 0;
  readonly #limitBreak: number;

  constructor(limitBreak: number) {
    this.#limitBreak = limitBreak;
  }

  enter(now: Date): Ticket | null {
    if (this.#opensAt === null) return { first: false };
    if (this.#someoneIsFirst || now.getTime() < this.#opensAt) return null;
    this.#someoneIsFirst = true;
    return { first: true };
  }

  worked(ticket: Ticket): void {
    this.#failures = 0;
    // A call from before the break says nothing about now.
    if (ticket.first) this.#opensAt = null;
    this.leave(ticket);
  }

  /** The account reported its limit. Returns when to try again. */
  limited(ticket: Ticket, now: Date, until?: Date | null): Date {
    this.leave(ticket);
    return this.#close(ticket, now, Math.max(this.#limitBreak, (until?.getTime() ?? 0) - now.getTime()));
  }

  /** Others need what is left. Open calls finish, and nobody calls before then. Returns false when that was settled already. */
  pause(ticket: Ticket, until: Date): boolean {
    this.leave(ticket);
    this.#failures = 0;
    if (this.#opensAt !== null && this.#opensAt >= until.getTime()) return false;
    this.#opensAt = until.getTime();
    return true;
  }

  /** Something else went wrong. Returns when to try again, or null when the others can go on. */
  failed(ticket: Ticket, now: Date): Date | null {
    this.#failures += 1;
    this.leave(ticket);
    if (!ticket.first && this.#failures < MANY_FAILURES) return null;
    return this.#close(ticket, now, Math.min(this.#limitBreak, SHORT_BREAK * this.#failures));
  }

  /** The call never happened, or was stopped. */
  leave(ticket: Ticket): void {
    if (ticket.first) this.#someoneIsFirst = false;
  }

  #close(ticket: Ticket, now: Date, milliseconds: number): Date {
    // The other calls of the same moment fail too, and must not make the break longer.
    if (this.#opensAt === null || ticket.first) this.#opensAt = now.getTime() + milliseconds;
    return new Date(this.#opensAt);
  }
}
