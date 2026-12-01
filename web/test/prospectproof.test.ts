// "How to get in the door" (src/prospectproof.ts): the label rules and their thresholds, peers (organizations only), the people-row
// drop and the proof sentence. The privacy rule is checked on every shown field.
import { describe, expect, it } from "vitest";
import { DOOR_MAX_AGE, LOCAL_SHARE, MAX_PEERS, NEW_MIN_SHARE, REPEAT_MAX_NEW, SMALL_TOTAL, doorFor, orgGrant, orgGrants, orgName, peersFor, placeName, proofFor } from "../src/prospectproof";
import { prospectFor } from "../src/prospects";
import type { FoundationRec, SampleGrant } from "../src/score";

const today = new Date(2026, 11, 1);
const g = (to: string, city = "BRADENTON", purpose = "general support", amount: number | null = 5000, state = "FL"): SampleGrant => ({ to, city, state, purpose, amount, o: 1 });
const rec = (extra: Partial<FoundationRec> = {}): FoundationRec => ({
  ein: "111111111", name: "TEST FOUNDATION", city: "TAMPA", state: "FL", tax_year: "2025", kind: "Private foundation",
  website: "", preselected_only: false, apply: null, grant_count: 40, grant_median: 5000, grants_total: 400_000,
  grant_min: 500, grant_max: 40_000, recipient_states: { FL: 30, GA: 10 }, top_purposes: ["literacy"],
  sample_grants: [], url: "https://projects.propublica.org/nonprofits/organizations/111111111", ...extra,
} as FoundationRec);
const hist = (h: Partial<NonNullable<FoundationRec["hist"]>>) => ({ y: [2022, 2023, 2024, 2025], n: [9, 9, 9, 9], steady: true, new: null, ...h });

describe("label rules for how to get in the door", () => {
  it("invitation only: preselected, no unsolicited requests, or closed on its website", () => {
    const want = "Invitation only: start with a short letter of inquiry";
    expect(doorFor(rec({ preselected_only: true }), today)).toMatchObject({ kind: "invitation", label: want });
    expect(doorFor(rec({ apply: { restrictions: "We do not accept unsolicited requests." } }), today).label).toBe(want);
  });
  it("closed on its website is its own label, not invitation only", () => {
    expect(doorFor(rec({ _cycle: { s: "closed", at: "2026-11-01" } }), today)).toMatchObject({ kind: "closed", label: "Not taking requests right now: check its website for when it reopens" });
  });
  it("serving residents of a place, or organizations like a congregation, is not a funder of people", () => {
    const orgs = [g("Anshei Emuna Congregation"), g("Dor Achva Yeshiva"), g("Ariel Yaniv Payne")];
    expect(doorFor(rec({ preselected_only: true, sample_grants: orgs, apply: { restrictions: "Invests in organizations serving residents of Greater Williamsburg" } }), today).kind).toBe("invitation");
    const two = ["Canticle Productions", "Dakota Pro Musica", "Agl Landscape Architects", "Amy Nelson", "Aubrey Roemmich"].map((n) => g(n));
    expect(doorFor(rec({ preselected_only: true, sample_grants: two }), today).kind).toBe("invitation"); // 1 of 5 is a person by name
  });
  it("a funder of people or of a defined group is unclear even when preselected", () => {
    const people = ["Lisa Thomas", "Leslie Clifford", "Amy Nelson"].map((n) => g(n));
    expect(doorFor(rec({ preselected_only: true, sample_grants: people }), today).kind).toBe("unclear");
    for (const t of ["Graduates of Lee High School", "Members of the church", "Grants are limited to residents of Dade County", "Employees of the company"]) {
      expect(doorFor(rec({ preselected_only: true, apply: { restrictions: t } }), today).kind, t).toBe("unclear");
    }
  });
  it("invitation wins over a history of new names", () => {
    expect(doorFor(rec({ preselected_only: true, hist: hist({ new: 0.9 }) }), today).kind).toBe("invitation");
  });
  it(`new names: at least ${NEW_MIN_SHARE * 100}% of the latest year's grantees were new, and the return is at most ${DOOR_MAX_AGE} years old`, () => {
    expect(doorFor(rec({ hist: hist({ new: NEW_MIN_SHARE }) }), today)).toMatchObject({ kind: "new-names", label: "Gave to new organizations in the last 2 years: open to new names" });
    expect(doorFor(rec({ hist: hist({ new: NEW_MIN_SHARE - 0.01, steady: false }) }), today).kind).not.toBe("new-names");
    expect(doorFor(rec({ tax_year: "2023", hist: hist({ new: 0.9 }) }), today).kind).not.toBe("new-names"); // 3 years old
  });
  it(`same groups: grants every one of four years and at most ${REPEAT_MAX_NEW * 100}% new`, () => {
    expect(doorFor(rec({ hist: hist({ new: REPEAT_MAX_NEW }) }), today)).toMatchObject({ kind: "same-groups", label: "Gives to the same groups each year: hard to break in" });
    expect(doorFor(rec({ hist: hist({ new: REPEAT_MAX_NEW, steady: false }) }), today).kind).not.toBe("same-groups");
    expect(doorFor(rec({ hist: hist({ new: REPEAT_MAX_NEW + 0.05 }) }), today).kind).not.toBe("same-groups"); // the gap between the two is "unclear"
  });
  it(`small and local: at most $${SMALL_TOTAL.toLocaleString("en-US")} given and ${LOCAL_SHARE * 100}% to its own state`, () => {
    expect(doorFor(rec({ grants_total: SMALL_TOTAL, recipient_states: { FL: 32, GA: 8 } }), today)).toMatchObject({ kind: "small-local", label: "Small and local" });
    expect(doorFor(rec({ grants_total: SMALL_TOTAL + 1, recipient_states: { FL: 40 } }), today).kind).toBe("unclear");
    expect(doorFor(rec({ grants_total: 50_000, recipient_states: { FL: 20, GA: 20 } }), today).kind).toBe("unclear");
  });
  it("says what the filings show, never certain, and names no one", () => {
    const d = doorFor(rec({ hist: hist({ new: 0.5 }) }), today);
    expect(d.basis).toBe("50% of the groups it funded in 2025 were new to it");
    expect(doorFor(rec(), today).label).toMatch(/^No clear pattern in its filings/);
  });
});

describe("people rows are dropped before anything is counted or shown", () => {
  it("keeps organizations and drops people, whatever their purpose", () => {
    const keep = ["Bradenton Literacy Council Inc", "Boys & Girls Clubs of Sarasota", "Community Foundation of Sarasota County", "St Vincent de Paul Society", "West Virginia Symphony Orchestra", "Gulf Coast Humane Society"];
    // A surname or a title leading the name is dropped; a place word of the grant itself is kept.
    const drop = ["Jane Q Smith", "SMITH, JOHN", "Dr Phil Jones", "Robert Jones Jr", "John Smith Foundation", "Mary Lou Retton Center", "Phillip and Patricia Frost Museum of Science", "Cal Poly Foundation FBO Hannah Fund",
      "Ochsner Clinic Foundation Karen Anklam", "Arkansas Symphony Orchestra - Joan Bass", "Archbishop Molloy High School", "Reitz Memorial High School", "Phelps Mansion Museum", "Didi Hirsch Mental Health Services", "Jamieson Community Center", "12 Elm Street", "Estate of Jane Doe", "Tom Lee Scholarship Fund", "Pat Jones c/o Bank"];
    const here = new Set(["bradenton", "sarasota"]);
    for (const n of keep) expect(orgName(n, here), n).toBe(true);
    for (const n of drop) expect(orgName(n), n).toBe(false);
  });
  it("drops a grant whose purpose says scholarship, tuition, medical or an individual's need, even to an organization", () => {
    for (const p of ["SCHOLARSHIP", "tuition assistance", "medical expenses", "financial aid", "individual need", "funeral costs", "student aid", "hardship relief"]) {
      expect(orgGrant(g("Bradenton Literacy Council Inc", "BRADENTON", p)), p).toBe(false);
    }
    expect(orgGrant(g("Bradenton Literacy Council Inc", "BRADENTON", "general operations"))).toBe(true);
  });
  it("drops the rows of a record that mixes people and organizations", () => {
    const r = rec({ sample_grants: [g("Jane Q Smith"), g("Bradenton Literacy Council Inc"), g("Habitat for Humanity of Bradenton", "BRADENTON", "scholarship"), g("Bay Area Youth Center")] });
    expect(orgGrants(r).map((x) => x.to)).toEqual(["Bradenton Literacy Council Inc", "Bay Area Youth Center"]);
  });
  it("shows no city that is a mailing address or holds a person", () => {
    expect(placeName({ city: "PO BOX 12" })).toBe("");
    expect(placeName({ city: "c/o Jane Smith" })).toBe("");
    expect(placeName({ city: "BRADENTON" })).toBe("Bradenton");
  });
});

describe("the names the first audit found leaking (EINs 844160511, 416391573, 201240972, 541822359, 237024262, 261275074)", () => {
  const leaks = ["Rita Welsh Adult Learning Center", "Wanda L Bass School of Music", "Camp Ben Franken", "Molly Jane Mission", "Jeffrey W Gabel Endowed Fund"];
  it("is never shown without the export's vouch, whatever the name looks like", () => {
    for (const n of leaks) expect(orgGrant({ ...g(n), o: undefined }), n).toBe(false);
    expect(peersFor(rec({ sample_grants: leaks.map((n) => ({ ...g(n), o: undefined })) }), ["literacy"], [], "FL")).toEqual([]);
  });
  it("is dropped by the name rules too when it carries a middle initial", () => {
    expect(orgName("Wanda L Bass School of Music", new Set(["bradenton"]))).toBe(false);
    expect(orgName("Jeffrey W Gabel Endowed Fund")).toBe(false);
    expect(orgName("The John Smith Center")).toBe(false); // "the" no longer excuses a given name
  });
});

describe("themes match whole words", () => {
  it("does not read OPERATING as opera, Environmental as mental, or Safe House as housing", () => {
    const grants = [g("Bradenton Community Center", "BRADENTON", "GENERAL OPERATING"), g("Mt Environmental Information Center", "BRADENTON", "support"), g("Safe House Project Inc", "BRADENTON", "support")];
    const themes = proofFor(rec({ sample_grants: grants }), [], [], "FL").themes.map((t) => t.theme);
    expect(themes).not.toContain("arts and culture");
    expect(themes).not.toContain("mental health and recovery");
    expect(themes).not.toContain("housing and homelessness");
  });
});

describe("a funder whose listed grants went to people", () => {
  it("is not called open to new organizations", () => {
    const people = ["Lisa Thomas", "Karen Clifford", "Amy Nelson", "Susan Roemmich"].map((n) => g(n));
    expect(doorFor(rec({ sample_grants: [...people, g("Bradenton Literacy Council Inc")], hist: hist({ new: 0.5 }) }), today).kind).toBe("unclear");
    expect(doorFor(rec({ sample_grants: [g("Bradenton Literacy Council Inc"), g("Bay Area Youth Center"), g("Palmetto Food Pantry")], hist: hist({ new: 0.5 }) }), today).kind).toBe("new-names");
  });
});

describe("peers: organizations only, most like you first", () => {
  const grants = [
    g("Jane Q Smith", "BRADENTON", "literacy tutoring"), g("Tampa Bay Arts Center", "TAMPA", "arts"), g("Bradenton Literacy Council Inc", "BRADENTON", "adult literacy"),
    g("Gulf Coast Humane Society", "FORT MYERS"), g("Sarasota Reading Center", "SARASOTA", "reading tutoring"), g("Orlando Youth Center", "ORLANDO"),
    g("Palmetto Food Pantry", "PALMETTO"), g("Atlanta Opera", "ATLANTA", "general", 9000, "GA"), g("Bradenton Literacy Council Inc", "BRADENTON", "capital"),
  ];
  it("lists at most five organizations, never a person, each once, key words first and then your cities", () => {
    const peers = peersFor(rec({ sample_grants: grants }), ["literacy", "tutoring", "reading"], ["bradenton", "sarasota"], "FL");
    expect(peers.length).toBe(MAX_PEERS);
    expect(peers.map((p) => p.name).slice(0, 2)).toEqual(["Sarasota Reading Center", "Bradenton Literacy Council Inc"]); // two key words beat one
    expect(peers.map((p) => p.name)).not.toContain("Jane Q Smith");
    expect(new Set(peers.map((p) => p.name)).size).toBe(peers.length);
    expect(peers[0].why).toBe("matches tutoring, reading; in your area");
  });
  it("links to ProPublica only when the grantee has its own EIN (the returns' grant lists carry none)", () => {
    const withEin = { ...g("Bradenton Literacy Council Inc"), ein: "59-1234567" } as SampleGrant;
    expect(peersFor(rec({ sample_grants: [withEin] }), [], [], "FL")[0].href).toBe("https://projects.propublica.org/nonprofits/organizations/591234567");
    expect(peersFor(rec({ sample_grants: [g("Bradenton Literacy Council Inc")] }), [], [], "FL")[0].href).toBeUndefined();
  });
  it("has no peers when every listed grant is to a person", () => {
    expect(peersFor(rec({ sample_grants: [g("Jane Q Smith"), g("SMITH, JOHN")] }), ["literacy"], [], "FL")).toEqual([]);
  });
});

describe("the proof sentence", () => {
  const sample = [
    g("Bradenton Literacy Council Inc", "BRADENTON", "adult literacy", 5000), g("Sarasota Reading Center", "SARASOTA", "reading tutoring", 5000),
    g("Bay Area Youth Center", "TAMPA", "youth", 20_000), g("Jane Q Smith", "BRADENTON", "literacy", 99_999), g("Palmetto Food Pantry", "PALMETTO", "food", 3000),
  ];
  it("counts its listed grants to organizations that mention your key words, in your places, with their typical size", () => {
    const p = proofFor(rec({ sample_grants: sample }), ["literacy", "reading"], ["bradenton", "sarasota"], "FL");
    expect(p.sentence).toBe("2 of its 5 listed grants went to groups whose name or purpose mentions literacy and reading, in Bradenton and Sarasota, typically $5k for those. Only 4 of the 5 could be confirmed as organizations, and only those are counted.");
    expect(p.orgs).toBe(4);
    expect(p.listed).toBe(5);
    expect(p.here).toBe(2);
    expect(p.inState).toBe(30);
    expect(p.stateTotal).toBe(40);
    expect(p.sentence).not.toMatch(/jane|smith|99/i);
  });
  it("says the place only when it matched, and falls back to the kinds it funds", () => {
    expect(proofFor(rec({ sample_grants: sample }), ["literacy"], ["naples"], "FL").sentence).toBe("1 of its 5 listed grants went to groups whose name or purpose mentions literacy, typically $5k for those. Only 4 of the 5 could be confirmed as organizations, and only those are counted.");
    const kinds = proofFor(rec({ sample_grants: sample }), ["opera"], [], "FL");
    expect(kinds.sentence).toMatch(/^\d of its 5 listed grants went to groups in [a-z -]+/);
    expect(kinds.themes.length).toBeGreaterThan(0);
  });
  it("says nothing when too few organizations are listed", () => {
    expect(proofFor(rec({ sample_grants: [g("Jane Q Smith")] }), ["literacy"], [], "FL").sentence).toBe("");
  });
});

describe("a prospect carries the new fields without changing its score", () => {
  const profile = { keywords: ["literacy"], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today, state: "FL" };
  const sample = [g("Bradenton Literacy Council Inc", "BRADENTON", "literacy"), g("Jane Q Smith"), g("Sarasota Reading Center", "SARASOTA", "reading"), g("Bay Area Youth Center", "TAMPA")];
  it("adds proof, a door label and peers, and shows no person anywhere on them", () => {
    const x = prospectFor(rec({ sample_grants: sample, hist: hist({ new: 0.5 }) }), profile, "FL", ["bradenton"], "")!;
    expect(x.door.kind).toBe("new-names");
    expect(x.peers.length).toBe(3);
    expect(JSON.stringify([x.proof, x.door, x.peers])).not.toMatch(/jane|smith/i);
  });
  it("lists no purpose that is for a person or holds a name among what it funded", () => {
    const x = prospectFor(rec({ top_purposes: ["scholarship fund", "dr gujral - emerging leader award", "literacy programs", "general support"] }), profile, "FL", [], "")!;
    expect(x.facts.kinds).toEqual(["literacy programs", "general support"]);
  });
});
