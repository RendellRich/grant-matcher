// Which result tabs are drawn. A tab is [key, label, strong and possible together, strong alone]; a null count is a list
// still being read.
export type TabRow = [key: string, label: string, count: number | null, strong: number | null];

/** A source tab that reads "0 +0" has nothing to open, so it isn't drawn. Shortlist stays (it starts empty) and so does Local
 *  (its governments for the rest of the state wait in its panel). When no source has a match at all, every tab stays, so
 *  the page can still say so and offer the long shots. */
export function hideEmptyTabs<T extends TabRow>(tabs: T[]): T[] {
  const anyMatch = tabs.some(([k, , c]) => k !== "shortlist" && k !== "loc" && c !== null && c > 0);
  return anyMatch ? tabs.filter(([k, , c]) => c !== 0 || k === "shortlist" || k === "loc") : tabs;
}
