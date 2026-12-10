// Outreach emails link to the site with ?start. That link should open on the blank
// "Which grants fit your work?" prompt rather than on a sample organization's results.
export const startsBlank = (search: string): boolean => new URLSearchParams(search).has("start");
