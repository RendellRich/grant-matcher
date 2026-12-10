// The visitor's light or dark choice. With no choice saved, the page follows the system setting. A choice is kept in
// localStorage and in a cookie for all of solutionsbyrich.com, so the Solutions by Rich site (a different address, which
// cannot read this one's storage) can show the same theme. The head script in index.html applies it before the first
// paint; inside ETO's frame (embed mode) nothing is read or saved and the system setting rules.
export type Theme = "light" | "dark";
export const THEME_KEY = "gm-theme";
/** The browser bar color for each theme, as the theme-color metas in index.html set them. */
export const THEME_COLOR: Record<Theme, string> = { light: "#0b0c0f", dark: "#0b0c0f" }; // the SBR top bar, the same in both
const YEAR = 60 * 60 * 24 * 365;

export const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

/** The cookie that carries the choice: shared across solutionsbyrich.com only on that domain and its subdomains. */
export function themeCookie(theme: Theme, host: string): string {
  const shared = host === "solutionsbyrich.com" || host.endsWith(".solutionsbyrich.com");
  return `${THEME_KEY}=${theme}; Path=/; Max-Age=${YEAR}; SameSite=Lax${shared ? "; Domain=solutionsbyrich.com; Secure" : ""}`;
}

/** The choice in a document.cookie string, or null. */
export function cookieTheme(cookie: string): Theme | null {
  const m = cookie.match(/(?:^|;\s*)gm-theme=(light|dark)(?:;|$)/);
  return m ? (m[1] as Theme) : null;
}

export function savedTheme(): Theme | null {
  try { const v = localStorage.getItem(THEME_KEY); if (isTheme(v)) return v; } catch { /* storage blocked */ }
  try { return cookieTheme(document.cookie); } catch { return null; }
}

export const systemTheme = (): Theme => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

/** The theme on screen now: the saved choice the head script applied, else the system's. */
export function shownTheme(): Theme {
  const t = document.documentElement.getAttribute("data-theme");
  return isTheme(t) ? t : systemTheme();
}

export function chooseTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", THEME_COLOR[theme]);
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage blocked: the cookie still carries it */ }
  try { document.cookie = themeCookie(theme, location.hostname); } catch { /* cookies off: this page still switches */ }
}
