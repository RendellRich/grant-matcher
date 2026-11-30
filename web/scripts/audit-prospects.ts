// Before-and-after counts for the data audit of #72, over every state's tidied file (see test/prospects-audit.test.ts).
//   node audit-prospects.js <folder of foundations-XX.json / community-XX.json files>
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { applyContacts, looksLikePerson } from "../src/contact";
import { namesAPerson } from "../src/contact";
import { prospectFor, scholarshipFund } from "../src/prospects";
import type { FoundationRec } from "../src/score";

const dir = process.argv[2];
const profile = { keywords: [], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today: new Date(), state: "" };
const states = [...new Set(readdirSync(dir).map((f) => f.match(/^(?:foundations|community)-([A-Z]{2})\.json(?:\.gz)?$/)?.[1]).filter(Boolean) as string[])].sort();
const seen = new Set<string>(), seenAll = new Set<string>();
const n: Record<string, number> = {};
const bump = (k: string, by = 1) => { n[k] = (n[k] ?? 0) + by; };
const sample: string[] = [];
for (const st of states) {
  const by = new Map<string, FoundationRec>();
  for (const prefix of ["foundations", "community"]) for (const ext of ["json", "json.gz"]) {
    const f = `${dir}/${prefix}-${st}.${ext}`;
    if (!existsSync(f)) continue;
    const raw = readFileSync(f);
    for (const r of JSON.parse((ext === "json" ? raw : gunzipSync(raw)).toString("utf8")).foundations as FoundationRec[]) { r.kind = r.kind || (prefix === "foundations" ? "Private foundation" : r.kind); by.set(String(r.ein), r); }
  }
  for (const r of by.values()) {
    const priv = (r.kind ?? "Private foundation") === "Private foundation";
    const a = (r._apply ?? {}) as Record<string, string>;
    if (!seenAll.has(r.ein)) {
      seenAll.add(r.ein);
      if (priv) {
        bump("all private");
        const c = applyContacts(r);
        if (a.contact && looksLikePerson(a.contact) ) bump("card: private foundations with a person as contact in the return");
        if (c.contact) bump("card: private foundations showing a Contact row");
        if (a.email && !c.email) bump("card: non-office emails hidden");
        if (c.email) bump("card: office emails shown");
        if (c.mail) bump("card: private addresses shown");
        if (a.address) bump("card: private addresses in the returns");
        if (c.phone) bump("card: private phones shown");
        if (a.phone) bump("card: private phones in the returns");
      }
    }
    if (scholarshipFund(r)) bump("records left out as scholarship or people funds (all states, unique below)", seenAll.has(r.ein + "s") ? 0 : 1), seenAll.add(r.ein + "s");
    if (a.materials && namesAPerson(a.materials, a.contact) || a.deadlines && namesAPerson(a.deadlines, a.contact)) bump("records whose how-to-apply text names a person or a street (would have shown before)", seenAll.has(r.ein + "n") ? 0 : 1), seenAll.add(r.ein + "n");
    if (seen.has(r.ein)) continue;
    const x = prospectFor(r, { ...profile, state: st }, st, [], "");
    if (!x) continue;
    seen.add(r.ein);
    bump("prospects");
    if (priv) bump("private prospects");
    if (priv && x.approach.rows.some((w) => w.label === "Phone")) bump("private prospects with a Phone row");
    if (priv && x.approach.rows.some((w) => w.label === "Mail")) bump("private prospects with a Mail row");
    if (priv && x.approach.rows.some((w) => w.label === "Mail") && /\bunit\b/i.test(a.address ?? "")) bump("private prospects with a Mail row and Unit in the filed address");
    const text = x.approach.rows.filter((w) => w.label.startsWith("What") || w.label.startsWith("Deadlines"));
    if (text.length) bump("prospects with free text shown");
    if (x.approach.how.startsWith("Check its website or write")) bump("prospects where free text was left out");
    if (x.why.some((l) => l.startsWith("Its return says how to apply"))) {
      bump("prospects saying 'says how to apply'");
      if (!a.materials) bump("  ... on a contact name alone");
    }
    if (/scholarship|student|tuition/i.test(r.name)) bump("named scholarship or student funds");
    if (r.preselected_only) { bump("preselected-only prospects"); if (/preselected/.test(x.check[0] ?? "")) bump("  ... with the preselected line first"); }
    if (text.length && sample.length < 25 && Math.random() < 0.01) sample.push(`${r.name}: ${text.map((w) => w.text).join(" | ")}`);
  }
}
console.log(JSON.stringify(n, null, 1));
console.log(sample.join("\n"));
