// "How to get in the door" (src/prospectproof.ts): the label rules and their thresholds, peers (organizations only), the people-row
// drop and the proof sentence. The privacy rule is checked on every shown field.
import { describe, expect, it } from "vitest";
import { DOOR_MAX_AGE, LOCAL_SHARE, MAX_PEERS, NEW_MIN_SHARE, REPEAT_MAX_NEW, SMALL_TOTAL, doorFor, orgGrant, orgGrants, orgName, peersFor, placeName, proofFor } from "../src/prospectproof";
import { prospectFor } from "../src/prospects";
import type { FoundationRec, SampleGrant } from "../src/score";

const today = new Date(2026, 11, 1);
const g = (to: string, city = "BRADENTON", purpose = "general support", amount: number | null = 5000, state = "FL"): SampleGrant => ({ to, city, state, purpose, amount });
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
    expect(doorFor(rec({ _cycle: { s: "closed", at: "2026-11-01" } }), today).label).toBe(want);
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
    const keep = ["Manatee Literacy Council Inc", "Boys & Girls Clubs of Sarasota", "Community Foundation of Sarasota County", "St Vincent de Paul Society", "West Virginia Symphony Orchestra", "Gulf Coast Humane Society"];
    const drop = ["Jane Q Smith", "SMITH, JOHN", "Dr Phil Jones", "Robert Jones Jr", "John Smith Foundation", "Mary Lou Retton Center", "Phillip and Patricia Frost Museum of Science", "Cal Poly Foundation FBO Hannah Fund",
      "Ochsner Clinic Foundation Karen Anklam", "Arkansas Symphony Orchestra - Joan Bass", "12 Elm Street", "Estate of Jane Doe", "Tom Lee Scholarship Fund", "Pat Jones c/o Bank"];
    for (const n of keep) expect(orgName(n), n).toBe(true);
    for (const n of drop) expect(orgName(n), n).toBe(false);
  });
  it("drops a grant whose purpose says scholarship, tuition, medical or an individual's need, even to an organization", () => {
    for (const p of ["SCHOLARSHIP", "tuition assistance", "medical expenses", "financial aid", "individual need", "funeral costs", "student aid", "hardship relief"]) {
      expect(orgGrant(g("Manatee Literacy Council Inc", "BRADENTON", p)), p).toBe(false);
    }
    expect(orgGrant(g("Manatee Literacy Council Inc", "BRADENTON", "general operations"))).toBe(true);
  });
  it("drops the rows of a record that mixes people and organizations", () => {
    const r = rec({ sample_grants: [g("Jane Q Smith"), g("Manatee Literacy Council Inc"), g("Habitat for Humanity of Manatee", "BRADENTON", "scholarship"), g("Bay Area Youth Center")] });
    expect(orgGrants(r).map((x) => x.to)).toEqual(["Manatee Literacy Council Inc", "Bay Area Youth Center"]);
  });
  it("shows no city that is a mailing address or holds a person", () => {
    expect(placeName({ city: "PO BOX 12" })).toBe("");
    expect(placeName({ city: "c/o Jane Smith" })).toBe("");
    expect(placeName({ city: "BRADENTON" })).toBe("Bradenton");
  });
});

describe("peers: organizations only, most like you first", () => {
  const grants = [
    g("Jane Q Smith", "BRADENTON", "literacy tutoring"), g("Tampa Bay Arts Center", "TAMPA", "arts"), g("Manatee Literacy Council Inc", "BRADENTON", "adult literacy"),
    g("Gulf Coast Humane Society", "FORT MYERS"), g("Sarasota Reading Center", "SARASOTA", "reading tutoring"), g("Orlando Youth Center", "ORLANDO"),
    g("Palmetto Food Pantry", "PALMETTO"), g("Atlanta Opera", "ATLANTA", "general", 9000, "GA"), g("Manatee Literacy Council Inc", "BRADENTON", "capital"),
  ];
  it("lists at most five organizations, never a person, each once, key words first and then your cities", () => {
    const peers = peersFor(rec({ sample_grants: grants }), ["literacy", "tutoring", "reading"], ["bradenton", "sarasota"], "FL");
    expect(peers.length).toBe(MAX_PEERS);
    expect(peers.map((p) => p.name).slice(0, 2)).toEqual(["Sarasota Reading Center", "Manatee Literacy Council Inc"]); // two key words beat one
    expect(peers.map((p) => p.name)).not.toContain("Jane Q Smith");
    expect(new Set(peers.map((p) => p.name)).size).toBe(peers.length);
    expect(peers[0].why).toBe("matches tutoring, reading; in your area");
  });
  it("links to ProPublica only when the grantee has its own EIN (the returns' grant lists carry none)", () => {
    const withEin = { ...g("Manatee Literacy Council Inc"), ein: "59-1234567" } as SampleGrant;
    expect(peersFor(rec({ sample_grants: [withEin] }), [], [], "FL")[0].href).toBe("https://projects.propublica.org/nonprofits/organizations/591234567");
    expect(peersFor(rec({ sample_grants: [g("Manatee Literacy Council Inc")] }), [], [], "FL")[0].href).toBeUndefined();
  });
  it("has no peers when every listed grant is to a person", () => {
    expect(peersFor(rec({ sample_grants: [g("Jane Q Smith"), g("SMITH, JOHN")] }), ["literacy"], [], "FL")).toEqual([]);
  });
});

describe("the proof sentence", () => {
  const sample = [
    g("Manatee Literacy Council Inc", "BRADENTON", "adult literacy", 5000), g("Sarasota Reading Center", "SARASOTA", "reading tutoring", 5000),
    g("Bay Area Youth Center", "TAMPA", "youth", 20_000), g("Jane Q Smith", "BRADENTON", "literacy", 99_999), g("Palmetto Food Pantry", "PALMETTO", "food", 3000),
  ];
  it("counts its listed grants to organizations that mention your key words, in your places, with their typical size", () => {
    const p = proofFor(rec({ sample_grants: sample }), ["literacy", "reading"], ["bradenton", "sarasota"], "FL");
    expect(p.sentence).toBe("Of its 4 listed grants to organizations, 2 went to groups whose name or purpose mentions literacy and reading, in Bradenton and Sarasota, typically $5k.");
    expect(p.orgs).toBe(4);
    expect(p.listed).toBe(5);
    expect(p.here).toBe(2);
    expect(p.inState).toBe(30);
    expect(p.stateTotal).toBe(40);
    expect(p.sentence).not.toMatch(/jane|smith|99/i);
  });
  it("says the place only when it matched, and falls back to the kinds it funds", () => {
    expect(proofFor(rec({ sample_grants: sample }), ["literacy"], ["naples"], "FL").sentence).toBe("Of its 4 listed grants to organizations, 1 went to groups whose name or purpose mentions literacy, typically $5k.");
    const kinds = proofFor(rec({ sample_grants: sample }), ["opera"], [], "FL");
    expect(kinds.sentence).toMatch(/^Of its 4 listed grants to organizations, \d went to [a-z ]+ groups/);
    expect(kinds.themes.length).toBeGreaterThan(0);
  });
  it("says nothing when too few organizations are listed", () => {
    expect(proofFor(rec({ sample_grants: [g("Jane Q Smith")] }), ["literacy"], [], "FL").sentence).toBe("");
  });
});

describe("a prospect carries the new fields without changing its score", () => {
  const profile = { keywords: ["literacy"], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today, state: "FL" };
  const sample = [g("Manatee Literacy Council Inc", "BRADENTON", "literacy"), g("Jane Q Smith"), g("Sarasota Reading Center", "SARASOTA", "reading"), g("Bay Area Youth Center", "TAMPA")];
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
