// "Recurring local government programs": every HUD CDBG entitlement grantee in the local funder directory
// (grantmatch/funders.py), listed once as a yearly source of nonprofit funding. They are not open calls: no deadline,
// no countdown, nothing about this year's round is known here. HOME-only governments are left out (HOME mostly funds
// housing developers). Kept apart from the scorers and from every headline count.
import { profileKeywords, type ProfileForm } from "./profile";
import { nearFunders, type Funder } from "./funders";

export const LOCAL_TITLE = "Recurring local government programs";
export const LOCAL_SHORT = "Local";
export const RECURRING_LABEL = "Recurring local program. Some cities and counties that get CDBG open a yearly application for nonprofits (often called subrecipient or public services funding); others spend it on their own projects. Check their community development page for this year's round.";
export const PUBLIC_SERVICES_SHARE = 0.15;

export type LocalTier = "Strong" | "Possible" | "Elsewhere";
export interface LocalProgram { funder: Funder; cdbg: number; score: number; tier: LocalTier; place: boolean; themes: string[] }

/** Only governments with CDBG money; HOME-only ones are left out. */
export const cdbgGrantees = (rows: Funder[]) => rows.filter((f) => (f.programs.CDBG ?? 0) > 0);

/** The estimate: public services may take up to 15% of a grantee's CDBG (a cap on obligations: 15% of the grant plus 15% of
 *  last year's program income; a few grantees that spent more in 1982-83 are exempt), so this is a ceiling, not a budget. */
export const publicServicesCeiling = (cdbg: number) => Math.round(cdbg * PUBLIC_SERVICES_SHARE);

const THEMES: [string, RegExp][] = [
  ["community development", /community development|neighborhood|revitaliz|economic development|workforce|job training|infrastructure|public facilit|poverty|low.?income|community center/],
  ["housing", /housing|homeless|shelter|rental|tenant|eviction|homebuy|foreclos/],
  ["youth", /youth|child|teen|after.?school|tutor|mentor|literacy|dyslexia|student/],
  ["seniors", /senior|elder|older adult|aging|dementia|meals on wheels/],
  ["social services", /social service|human service|disabilit|autism|adhd|special ed|mental health|counsel|case manage|food bank|food pantry|food insecur|mental health|domestic violence|veteran|immigra|speech/],
];

/** Which of the five themes the profile's own words touch. */
export function missionThemes(f: ProfileForm): string[] {
  const text = [f.mission, ...profileKeywords(f)].join(" ").toLowerCase().replace(/_/g, " ");
  return THEMES.filter(([, re]) => re.test(text)).map(([name]) => name);
}

/** Strong needs a place match (a typed city or county the government covers, by the funders.ts matcher) and a theme.
 *  Possible is a place match alone. Governments with no place match are "Elsewhere": still listed, one card each, but
 *  never counted. Order: score (place 50, 15 per theme up to three), then CDBG. No score changes anywhere else. */
export function rankLocalPrograms(rows: Funder[], f: ProfileForm, counties: Record<string, string[]> | null): LocalProgram[] {
  const grantees = cdbgGrantees(rows);
  const near = nearFunders(grantees, f.cities, counties);
  const nearIds = new Set((near ?? []).map((x) => x.id));
  const themes = missionThemes(f);
  return grantees.map((funder): LocalProgram => {
    const place = nearIds.has(funder.id);
    const score = (place ? 50 : 0) + 15 * Math.min(themes.length, 3);
    const tier: LocalTier = place ? (themes.length ? "Strong" : "Possible") : "Elsewhere";
    return { funder, cdbg: funder.programs.CDBG ?? 0, score, tier, place, themes };
  }).sort((a, b) => b.score - a.score || b.cdbg - a.cdbg || a.funder.name.localeCompare(b.funder.name));
}

/** The local tab leaves with its list: another state's view, a blank profile or a new state with no list yet. */
export const localTabGone = (tab: string, away: boolean, hasList: boolean) => tab === "loc" && (away || !hasList);

/** The tab's place is held while the state's list is still being read (rows null). A list that was read, or couldn't be
 *  (rows empty), holds nothing. */
export const localTabHeld = (hasLocal: boolean, rows: unknown[] | null, away: boolean) => hasLocal && !rows && !away;

/** Whether focus is lost with the Local tab when it is taken away: focus is on the tab, or the tab is the selected one
 *  and focus is on the page or in its panel. Someone who has moved elsewhere keeps their place. */
export const localTakesFocus = (selected: boolean, on: "tab" | "panel" | "page" | "elsewhere") => on === "tab" || (selected && on !== "elsewhere");

/** Where that focus goes: to the tab shown selected (`shown`). `left` is the tab it was last put on ("" before any).
 *  Before results arrive no tab is picked yet (`tab` is ""), so the shown one may change once more, and focus follows
 *  only while it is still on the page or where it was put. `left` null: nothing more to do. */
export function localRefocus(left: string, onPage: boolean, focusedId: string, tab: string, shown: string): { focus: string | null; left: string | null } {
  if (tab === "loc") return { focus: null, left }; // the selection hasn't moved off it yet
  if (!onPage && focusedId !== `tab-${left}`) return { focus: null, left: null };
  return { focus: shown, left: tab ? null : shown };
}

export const countTier = (list: LocalProgram[], tier: LocalTier) => list.filter((p) => p.tier === tier).length;
