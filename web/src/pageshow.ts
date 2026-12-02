// A page left for Stripe or Google and reached again with the browser's Back button can come back from the back-forward cache
// exactly as it was left, with a button still "busy". `pageshow` fires with persisted=true then; `fn` runs only for that.
export function onRestoredFromCache(fn: () => void): () => void {
  const on = (e: Event) => { if ((e as PageTransitionEvent).persisted) fn(); };
  window.addEventListener("pageshow", on);
  return () => window.removeEventListener("pageshow", on);
}
