import type { NavigateFunction } from "react-router";

/** A jump on the page itself is a step of the browser, too, and leads nowhere else. */
const MOST = 8;
let isGoing = false;

/** To the page that opened this one. It is the entry before, and somebody who presses twice means it once. */
export function goesBack(navigate: NavigateFunction): void {
  if (isGoing) return;
  isGoing = true;
  const here = location.pathname;
  let steps = 1;
  const went = () => {
    if (location.pathname === here && steps < MOST) {
      steps += 1;
      return void navigate(-1);
    }
    removeEventListener("popstate", went);
    isGoing = false;
  };
  addEventListener("popstate", went);
  void navigate(-1);
}
