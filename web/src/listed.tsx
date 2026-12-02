// "Also listed under": the other places the export's dedup found the same grant (grantmatch/dedup.py), as one more fact on the
// card's facts line. The labels are fixed words ("Grants.gov forecast"), never text from a record.
export const ALSO_LISTED = "Also listed under";

export function AlsoListed(p: { listed?: string[] }) {
  if (!p.listed?.length) return null;
  return <span class="fact"><span class="sep" aria-hidden="true"> · </span><span class="sr-only">, </span>{ALSO_LISTED} {p.listed.join(", ")}</span>;
}
