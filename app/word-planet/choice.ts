import type { Book, Told } from "./book.ts";
import type { Hit } from "./play.ts";

/** A name can arrive after another press or while another page lies above this one. */
export function choices(book: Book, show: (game: Told, hit: Hit) => void) {
  let latest = 0;
  let asleep = false;
  const cancel = () => { latest += 1; };
  return {
    cancel,
    sleep(away: boolean) {
      asleep = away;
      cancel();
    },
    async open(hit: Hit) {
      if (asleep) return;
      const choice = ++latest;
      const told = book.told(hit.game) ?? (await book.name(hit.game, true));
      if (told && choice === latest) show(told, hit);
    },
  };
}
