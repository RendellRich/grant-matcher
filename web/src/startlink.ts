// Outreach emails link to the site with ?start. That link should open on the blank
// "Which grants fit your work?" prompt rather than on a sample organization's results.
export const startsBlank = (search: string): boolean => new URLSearchParams(search).has("start");

// The line under "Which grants fit your work?" that tells a first-time visitor who the tool is for.
export const ASK_LEDE = "Free for small nonprofits in every state. No account needed.";
