// The Solutions by Rich frame: a thin near-black bar on every page, the same in both themes, with the SBR logo (a link
// home to solutionsbyrich.com), then Grant Matcher's name, then the page's own links and the theme button.
// Inside ETO's frame (embed mode) the app keeps its plain masthead instead, with no SBR bar.
import type { ComponentChildren } from "preact";
import { ThemeToggle } from "./ui";

const BASE = import.meta.env.BASE_URL;

export function TopBar({ children }: { children?: ComponentChildren }) {
  return (
    <div class="topbar">
      <div class="topbar-inner">
        <div class="topbar-id">
          <a class="sbr-home" href="https://solutionsbyrich.com/">
            <img class="sbr-lockup" src={`${BASE}sbr-lockup.svg`} width="144" height="44" alt="" />
            <img class="sbr-symbol" src={`${BASE}sbr-symbol.svg`} width="26" height="28" alt="" />
            <span class="sr-only">Solutions by Rich home</span>
          </a>
          <span class="topbar-rule" aria-hidden="true" />
          <a class="name" href="#">Grant Matcher</a>
        </div>
        <div class="mast-links">
          {children ?? <ThemeToggle />}
        </div>
      </div>
    </div>
  );
}
