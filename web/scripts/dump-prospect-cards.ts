// Every "Funders to approach" card as the fields it shows (title, side, rows, proof, peers, links), one JSON object per card,
// for the privacy scan (no person names, emails, phones, street addresses or PO boxes). Writes nothing but the output file.
//
//   node dump-prospect-cards.js <dir with foundations-XX.json / community-XX.json> <out.json> [--keywords "a,b,c"]
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { money } from "../src/score";
import { withoutCareOf } from "../src/accepting";
import { placeName } from "../src/prospectproof";
import { prospectFor } from "../src/prospects";
import type { FoundationRec } from "../src/score";

const [dir, out] = [process.argv[2], process.argv[3]];
if (!dir || !out) { console.error("usage: dump-prospect-cards <dir> <out.json> [--keywords a,b]"); process.exit(1); }
const k = process.argv.indexOf("--keywords");
const keywords = k > 0 ? process.argv[k + 1].split(",").map((w) => w.trim()).filter(Boolean) : [];
const profile = { keywords, budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today: new Date(), state: "" };
const states = [...new Set(readdirSync(dir).map((f) => f.match(/^(?:foundations|community)-([A-Z]{2})\.json(?:\.gz)?$/)?.[1]).filter(Boolean) as string[])].sort();
const cards: unknown[] = [];
const doors: Record<string, number> = {};
const distinct = new Map<string, string>();
for (const st of states) {
  const by = new Map<string, FoundationRec>();
  for (const prefix of ["foundations", "community"]) for (const ext of ["json", "json.gz"]) {
    const f = `${dir}/${prefix}-${st}.${ext}`;
    if (!existsSync(f)) continue;
    const raw = readFileSync(f);
    for (const r of JSON.parse((ext === "json" ? raw : gunzipSync(raw)).toString("utf8")).foundations as FoundationRec[]) { r.kind = r.kind || (prefix === "foundations" ? "Private foundation" : r.kind); by.set(String(r.ein), r); }
  }
  for (const r of by.values()) {
    const x = prospectFor(r, { ...profile, state: st }, st, [], "");
    if (!x) continue;
    if (!distinct.has(r.ein)) { distinct.set(r.ein, x.door.kind); doors[x.door.kind] = (doors[x.door.kind] ?? 0) + 1; }
    cards.push({
      key: `${st}:${r.ein}`, title: withoutCareOf(r._name || r.name, r.ein), side: x.facts.typical ? `Typical ${money(x.facts.typical)}` : "", label: x.label,
      facts: [r.kind ?? "Private foundation", [placeName({ city: r._city || r.city }), r.state].filter(Boolean).join(", ")], history: x.history, why: x.why, check: x.check,
      door: [x.door.label, x.door.basis], proof: [x.proof.sentence, ...x.proof.themes.map((t) => `${t.theme} (${t.n})`)],
      peers: x.peers.map((q) => ({ name: q.name, place: q.place, why: q.why, href: q.href ?? "" })),
      rows: [["How", x.approach.how], ...x.approach.rows.map((w) => [w.label, `${w.text ?? ""} ${w.linkText ?? ""}`])],
      links: [r.url],
    });
  }
}
writeFileSync(out, JSON.stringify(cards));
console.log(JSON.stringify({ cards: cards.length, distinctProspects: distinct.size, doors }));
