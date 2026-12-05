// "Recurring local government programs" (src/localprograms.ts, src/localprogramlist.tsx): which governments are listed,
// the label on every card, the place match, and that nothing reads like an open call. Funders here are invented,
// except where a test reads the committed HUD and Census directory (public federal data, no names of people).
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Funder, FundersMeta } from "../src/funders";
import { LocalProgramCard, LocalProgramsView } from "../src/localprogramlist";
import { LOCAL_TITLE, RECURRING_LABEL, cdbgGrantees, countTier, localRefocus, localTabGone, localTabHeld, localTakesFocus, missionThemes, publicServicesCeiling, rankLocalPrograms } from "../src/localprograms";
import { BLANK, type ProfileForm } from "../src/profile";

const counties = { "Sample": ["Rivertown", "Katy"], "Other": ["Elsewhere"] };
const funder = (over: Partial<Funder> & { name: string }): Funder => ({
  id: over.name, level: "City", kind: "City government", counties: [], area: "", programs: { CDBG: 1000000 }, ...over,
});
const rows: Funder[] = [
  funder({ name: "Rivertown", counties: ["Sample"], area: "Sample County", website: "http://rivertown.example.gov" }),
  funder({ name: "Elsewhere", counties: ["Other"], area: "Other County", programs: { CDBG: 500000, HOME: 1 } }),
  funder({ name: "Home Only County", level: "County", kind: "County government", counties: ["Sample"], programs: { HOME: 900000 } }),
  funder({ name: "Zero CDBG", counties: ["Sample"], programs: { CDBG: 0, HOME: 5 } }),
];
const profile = (over: Partial<ProfileForm> = {}): ProfileForm => ({ ...BLANK, mission: "Free tutoring for children", cities: "Sample", ...over });
const info: FundersMeta = {
  states: ["FL"], fiscal_year: "2026", census_year: "2026", hud_page: "https://hud.example/page", hud_as_of: "2026-08-03",
  census_page: "https://census.example/page", census_as_of: "2026-08-13",
};

describe("who is listed", () => {
  it("keeps only governments with CDBG money, and says HOME-only ones are left out", () => {
    expect(cdbgGrantees(rows).map((f) => f.name)).toEqual(["Rivertown", "Elsewhere"]);
    expect(rankLocalPrograms(rows, profile(), counties).map((p) => p.funder.name).sort()).toEqual(["Elsewhere", "Rivertown"]);
    const text = JSON.stringify(LocalProgramsView({ list: rankLocalPrograms(rows, profile(), counties), info, state: "FL", stateName: "Florida" }));
    expect(text).toContain("HOME money are");
  });

  it("is one listing per government in the committed directory, and lists every CDBG grantee", () => {
    const all = JSON.parse(gunzipSync(readFileSync(new URL("../../data/funders.json.gz", import.meta.url))).toString("utf8")).funders as (Funder & { state: string })[];
    const listed = cdbgGrantees(all);
    expect(listed.length).toBe(all.filter((f) => (f.programs.CDBG ?? 0) > 0).length);
    expect(listed.length).toBeLessThan(all.length); // some governments get HOME only
    expect(new Set(listed.map((f) => f.id)).size).toBe(listed.length);
    expect(listed.every((f) => (f.programs.CDBG ?? 0) > 0)).toBe(true);
  });
});

describe("the label and the estimate", () => {
  const list = rankLocalPrograms(rows, profile(), counties);
  const text = (p = list[0]) => JSON.stringify(LocalProgramCard({ p, info, state: "FL" }));

  it("puts the recurring label on every card", () => {
    expect(RECURRING_LABEL).toBe("Recurring local program. Some cities and counties that get CDBG open a yearly application for nonprofits (often called subrecipient or public services funding); others spend it on their own projects. Check their community development page for this year's round.");
    expect(RECURRING_LABEL).not.toMatch(/usually|must/);
    for (const p of list) expect(text(p)).toContain(RECURRING_LABEL.replace(/'/g, "'"));
  });

  it("shows 15% of the CDBG amount as an estimate, with the HUD source and the Census website", () => {
    expect(publicServicesCeiling(1000000)).toBe(150000);
    expect(text()).toContain("Public services can use up to 15% of this");
    expect(text()).toContain("an estimate): a legal ceiling, not a budget, and many spend less or nothing on nonprofits");
    expect(text()).toContain("HUD FY 2026 formula allocations");
    expect(text()).toContain("http://rivertown.example.gov");
    expect(text(list[1])).toContain("No website listed.");
  });

  it("has no em dash", () => {
    expect(text() + JSON.stringify(LocalProgramsView({ list, info, state: "FL", stateName: "Florida" }))).not.toContain(String.fromCharCode(0x2014));
  });
});

describe("place match and mission fit", () => {
  it("matches a typed county or city to the governments that cover it", () => {
    const byName = (cities: string) => Object.fromEntries(rankLocalPrograms(rows, profile({ cities }), counties).map((p) => [p.funder.name, p.place]));
    expect(byName("Sample")).toEqual({ Rivertown: true, Elsewhere: false });
    expect(byName("Elsewhere")).toEqual({ Rivertown: false, Elsewhere: true });
    expect(byName("")).toEqual({ Rivertown: false, Elsewhere: false }); // no place typed: the state only
  });

  it("is Strong with a place and a theme, Possible with a place alone, and Elsewhere (not counted) without one", () => {
    const tiers = (f: ProfileForm) => Object.fromEntries(rankLocalPrograms(rows, f, counties).map((p) => [p.funder.name, p.tier]));
    expect(tiers(profile())).toEqual({ Rivertown: "Strong", Elsewhere: "Elsewhere" });
    expect(tiers(profile({ mission: "Choral music" }))).toEqual({ Rivertown: "Possible", Elsewhere: "Elsewhere" });
    expect(tiers(profile({ cities: "" }))).toEqual({ Rivertown: "Elsewhere", Elsewhere: "Elsewhere" });
    expect(rankLocalPrograms(rows, profile(), counties)[0].funder.name).toBe("Rivertown");
  });

  it("shows an uncounted government as one card under Elsewhere in your state", () => {
    const list = rankLocalPrograms(rows, profile(), counties);
    const text = JSON.stringify(LocalProgramsView({ list, info, state: "FL", stateName: "Florida" }));
    expect(text).toContain("Elsewhere in your state");
    expect(text.match(/"cdbg":/g)).toHaveLength(list.length); // one card per government
    expect(countTier(list, "Strong") + countTier(list, "Possible")).toBe(1);
  });

  it("holds the tab only while the list is being read, so a list that fails leaves no dead tab", () => {
    expect(localTabHeld(true, null, false)).toBe(true);
    // A failed read is stored as an empty list: no place is held and nothing is ranked into a tab.
    expect(localTabHeld(true, [], false)).toBe(false);
    expect(rankLocalPrograms([], BLANK, null)).toHaveLength(0);
    expect(localTabHeld(false, null, false)).toBe(false);
    expect(localTabHeld(true, null, true)).toBe(false);
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain(".catch(() => { if (live) setLocalRows([]);");
    expect(app).toContain("!localHeld && localTabGone("); // picking the held tab doesn't bounce off it
  });

  it("keeps keyboard focus on the selected tab when the held tab is taken away", () => {
    expect(localTakesFocus(true, "tab")).toBe(true);
    expect(localTakesFocus(false, "tab")).toBe(true);
    expect(localTakesFocus(true, "page")).toBe(true);
    expect(localTakesFocus(true, "panel")).toBe(true);
    expect(localTakesFocus(true, "elsewhere")).toBe(false); // moved on: focus is not pulled back
    expect(localTakesFocus(false, "page")).toBe(false);
    // After results: the selection moves, then focus goes to it, once.
    expect(localRefocus("", true, "", "loc", "loc")).toEqual({ focus: null, left: "" });
    expect(localRefocus("", true, "", "fdn", "fdn")).toEqual({ focus: "fdn", left: null });
    // Before results: no tab is picked, so the shown one takes focus and the one picked later takes it over.
    expect(localRefocus("", true, "", "", "fdn")).toEqual({ focus: "fdn", left: "fdn" });
    expect(localRefocus("fdn", false, "tab-fdn", "fed", "fed")).toEqual({ focus: "fed", left: null });
    expect(localRefocus("fdn", true, "", "fed", "fed")).toEqual({ focus: "fed", left: null });
    // The person moved in the meantime.
    expect(localRefocus("fdn", false, "p-mission", "fed", "fed")).toEqual({ focus: null, left: null });
    expect(localRefocus("", false, "", "fdn", "fdn")).toEqual({ focus: null, left: null });
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain("localTakesFocus(tab === \"loc\", on)");
    expect(app).toContain("tabRefs.current[next.focus]?.focus()");
  });

  it("leaves the local tab when its list goes away or another state is viewed", () => {
    expect(localTabGone("loc", false, true)).toBe(false);
    expect(localTabGone("loc", true, true)).toBe(true);
    expect(localTabGone("loc", false, false)).toBe(true);
    expect(localTabGone("fed", true, false)).toBe(false);
    const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
    expect(app).toContain("localTabGone(tab, away, Boolean(localList?.length))");
  });

  it("reads community development, housing, youth, seniors and social services wording", () => {
    const themes = (mission: string) => missionThemes(profile({ mission }));
    expect(themes("Neighborhood revitalization")).toEqual(["community development"]);
    expect(themes("Rental help to stop eviction")).toEqual(["housing"]);
    expect(themes("After-school youth mentoring")).toEqual(["youth"]);
    expect(themes("Meals on Wheels for older adults")).toContain("seniors");
    expect(themes("Counseling and case management")).toEqual(["social services"]);
    expect(themes("Choral music")).toEqual([]);
  });
});

describe("no deadline, and kept apart", () => {
  const list = rankLocalPrograms(rows, profile(), counties);
  const view = JSON.stringify(LocalProgramsView({ list, info, state: "FL", stateName: "Florida" }));
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

  it("shows no deadline, countdown or open status", () => {
    expect(view).not.toMatch(/deadline:|due |days left|closes|opens on|accepting now|open now|apply by/i);
    expect(Object.keys(list[0]).sort()).toEqual(["cdbg", "funder", "place", "score", "themes", "tier"]);
    expect(read("localprograms.ts")).not.toMatch(/close_date|sortClose|Date\(/);
  });

  it("counts its own strong and possible, and the headline never reads it", () => {
    expect(countTier(list, "Strong")).toBe(1);
    expect(countTier(list, "Possible")).toBe(0);
    for (const path of ["score.ts", "rank.ts", "entries.ts", "exports.ts", "summary.ts", "shortlist.ts", "seen.ts"]) {
      expect(read(path), path).not.toMatch(/localprogram/);
    }
    const app = read("app.tsx");
    expect(app).toContain('"loc", LOCAL_TITLE');
    expect(app.indexOf('"loc", LOCAL_TITLE')).toBeGreaterThan(app.indexOf("...tabKeys.map"));
    expect(app.indexOf('"loc", LOCAL_TITLE')).toBeLessThan(app.indexOf('["shortlist", "Shortlist"'));
    expect(LOCAL_TITLE).toBe("Recurring local government programs");
  });

});
