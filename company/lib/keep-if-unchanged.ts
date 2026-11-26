/**
 * Returns `previous` itself when `next` carries the same data, so React sees no change.
 * Background profile refreshes use this: a new object identity would re-run every effect keyed on
 * the profile and unmount the page the user is typing into (BTP-QA-004).
 */
export function keepIfUnchanged<T>(previous: T | null, next: T): T {
  return previous !== null && JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
}
