// Says something through the page's one live region (index.html, #gm-live). It is in the page from the first paint and
// filled after the page has mounted, so a screen reader reads each message once instead of missing it.
export function announce(text: string): void {
  const el = typeof document === "undefined" ? null : document.getElementById("gm-live");
  if (!el) return;
  el.textContent = "";
  if (text) window.setTimeout(() => { el.textContent = text; }, 60);
}
