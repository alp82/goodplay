/** Whether this browser has seen the line that invites somebody to save their games. It comes once. */
const KEY = "goodplay.invited";

export function wasInvited(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // Without a storage it would come every time.
    return true;
  }
}

export function noteInvited(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // It wasn't shown either.
  }
}

/** For the next person at this browser. */
export function forgetInvited(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
