// "Recurring local government programs": every HUD CDBG entitlement grantee in the local funder directory
// (grantmatch/funders.py), listed once as a yearly source of nonprofit funding. They are not open calls: no deadline,
// no countdown, nothing about this year's round is known here. HOME-only governments are left out (HOME mostly funds
// housing developers). Kept apart from the scorers and from every headline count.
import { profileKeywords, type ProfileForm } from "./profile";
import { nearFunders, type Funder } from "./funders";

export const LOCAL_TITLE = "Recurring local government programs";
export const LOCAL_SHORT = "Local";
export const RECURRING_LABEL = "Recurring local program. Cities and counties that receive CDBG usually open a yearly application for nonprofits (often called subrecipient or public services funding). Check their community development page for this year's round.";
export const PUBLIC_SERVICES_SHARE = 0.15;

export type LocalTier = "Strong" | "Possible" | "Long shot";
export interface LocalProgram { funder: Funder; cdbg: number; score: number; tier: LocalTier; place: boolean; themes: string[] }

/** Only governments with CDBG money; HOME-only ones are left out. */
export const cdbgGrantees = (rows: Funder[]) => rows.filter((f) => (f.programs.CDBG ?? 0) > 0);

/** The estimate: public services may take up to 15% of a grantee's CDBG (HUD's cap), so this is a ceiling, not a budget. */
export const publicServicesCeiling = (cdbg: number) => Math.round(cdbg * PUBLIC_SERVICES_SHARE);

const THEMES: [string, RegExp][] = [
  ["community development", /community development|neighborhood|revitaliz|economic development|workforce|job training|infrastructure|public facilit|poverty|low.?income|community center/],
  ["housing", /housing|homeless|shelter|rental|tenant|eviction|homebuy|foreclos/],
  ["youth", /youth|child|teen|after.?school|tutor|mentor|literacy|dyslexia|student|famil/],
  ["seniors", /senior|elder|older adult|aging|dementia|meals on wheels/],
  ["social services", /social service|human service|disabilit|autism|adhd|special ed|mental health|counsel|case manage|food|health|domestic violence|veteran|immigra|speech/],
];

/** Which of the five themes the profile's own words touch. */
export function missionThemes(f: ProfileForm): string[] {
  const text = [f.mission, ...profileKeywords(f)].join(" ").toLowerCase().replace(/_/g, " ");
  return THEMES.filter(([, re]) => re.test(text)).map(([name]) => name);
}

/** Place counts most (a typed city or county that the government covers: 50; just the state: 15), then 15 for each
 *  theme, up to three. Strong needs a place match and a theme; Possible is a place match or a theme; the rest are
 *  listed but not counted. The funders.ts place match is reused, and no score changes anywhere else. */
export function rankLocalPrograms(rows: Funder[], f: ProfileForm, counties: Record<string, string[]> | null): LocalProgram[] {
  const grantees = cdbgGrantees(rows);
  const near = nearFunders(grantees, f.cities, counties);
  const nearIds = new Set((near ?? []).map((x) => x.id));
  const themes = missionThemes(f);
  return grantees.map((funder): LocalProgram => {
    const place = nearIds.has(funder.id);
    const score = (place ? 50 : 15) + 15 * Math.min(themes.length, 3);
    const tier: LocalTier = place && themes.length ? "Strong" : place || themes.length ? "Possible" : "Long shot";
    return { funder, cdbg: funder.programs.CDBG ?? 0, score, tier, place, themes };
  }).sort((a, b) => b.score - a.score || b.cdbg - a.cdbg || a.funder.name.localeCompare(b.funder.name));
}

export const countTier = (list: LocalProgram[], tier: LocalTier) => list.filter((p) => p.tier === tier).length;
