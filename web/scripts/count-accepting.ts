// How many private foundations count as "accepting applications" (src/accepting.ts), once each nationally, by the state the
// foundation is in, and what its filing's deadline text gave: a date, "rolling", or only text. Reads the per-state files of the
// foundation refresh (foundations-XX.json.gz from the data-latest release, or tidied .json copies) and writes nothing unless
// --sample is given.
//
//   node count-accepting.js <dir with the files> [--json] [--sample N [seed]]   (--sample prints N random listings as JSON)
//   --cards file.json    also write every listing as its card shows it (rows, side, links), for a scan for personal details
//   --today yyyy-mm-dd   count as of that day (default: today)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { acceptingCheck, acceptingFor } from "../src/accepting";
import { writeFileSync } from "node:fs";
import { rankFoundationLists } from "../src/rank";
import type { FoundationRec, Profile } from "../src/score";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const dir = process.argv[2];
if (!dir) { console.error("usage: count-accepting <dir> [--json] [--sample N [seed]] [--today yyyy-mm-dd]"); process.exit(1); }
const day = arg("--today");
const today = day ? new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) : new Date();

const states = new Set(readdirSync(dir).map((f) => f.match(/^(?:foundations|community)-([A-Z]{2})\.json(?:\.gz)?$/)?.[1]).filter(Boolean) as string[]);
const byEin = new Map<string, FoundationRec>();
for (const st of [...states].sort()) {
  for (const prefix of ["foundations", "community"]) {
    const gz = existsSync(join(dir, `${prefix}-${st}.json.gz`));
    const file = join(dir, `${prefix}-${st}.json${gz ? ".gz" : ""}`);
    if (!existsSync(file)) continue;
    const raw = readFileSync(file);
    for (const r of JSON.parse((gz ? gunzipSync(raw) : raw).toString("utf8")).foundations as FoundationRec[]) {
      r.kind = r.kind || (prefix === "foundations" ? "Private foundation" : r.kind);
      byEin.set(String(r.ein), r);
    }
  }
}
const rows = new Map<string, { state: string; total: number; accepting: number; date: number; rolling: number; text: number; none: number }>();
const listed: { rec: FoundationRec; a: NonNullable<ReturnType<typeof acceptingFor>> }[] = [];
const tot = { total: 0, accepting: 0, date: 0, rolling: 0, text: 0, none: 0, method: 0, deadline: 0, both: 0 };
for (const r of byEin.values()) {
  if ((r.kind ?? "Private foundation") !== "Private foundation") continue;
  const row = rows.get(r.state) ?? { state: r.state, total: 0, accepting: 0, date: 0, rolling: 0, text: 0, none: 0 };
  rows.set(r.state, row);
  row.total += 1; tot.total += 1;
  const a = acceptingFor(r, today);
  if (!a) continue;
  listed.push({ rec: r, a });
  row.accepting += 1; tot.accepting += 1;
  row[a.deadline.kind] += 1; tot[a.deadline.kind] += 1;
  tot[a.via] += 1;
}
const eins = arg("--ein"); // comma-separated EINs: why each is listed or left out
if (eins) {
  for (const e of eins.split(",")) { const r = byEin.get(e); const v = r && acceptingCheck(r, today); console.log(e, v === undefined || v === null ? "unknown" : typeof v === "string" ? v : "LISTED"); }
  process.exit(0);
}
const left = arg("--excluded"); // N random private foundations with how-to-apply text that are not listed, with the filing
if (left) {
  let seed = +(process.argv[process.argv.indexOf("--excluded") + 2] ?? 1) || 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const ok = new Set(listed.map((x) => x.rec.ein));
  const pool = [...byEin.values()].filter((r) => (r.kind ?? "Private foundation") === "Private foundation" && !ok.has(r.ein)
    && Object.values((r._apply ?? r.apply ?? {}) as Record<string, string>).some((v) => /[a-z]{4}/i.test(String(v))));
  const out = [];
  for (let i = 0, want = Math.min(+left, pool.length); i < want; i++) {
    const [r] = pool.splice(Math.floor(rnd() * pool.length), 1);
    out.push({ ein: r.ein, state: r.state, preselected_only: r.preselected_only, why: acceptingCheck(r, today), filing: r._apply ?? r.apply });
  }
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
const sample = arg("--sample");
if (sample) {
  let seed = +(process.argv[process.argv.indexOf("--sample") + 2] ?? 1) || 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pool = [...listed];
  const out = [];
  for (let i = 0, want = Math.min(+sample, pool.length); i < want; i++) {
    const [x] = pool.splice(Math.floor(rnd() * pool.length), 1);
    out.push({ ein: x.rec.ein, state: x.rec.state, taxYear: x.a.taxYear, via: x.a.via, deadline: x.a.deadline,
      filing: x.rec.apply, preselected_only: x.rec.preselected_only });
  }
  console.log(JSON.stringify(out, null, 1));
} else if (process.argv.includes("--json")) console.log(JSON.stringify({ today: today.toISOString().slice(0, 10), totals: tot, states: [...rows.values()] }));
else {
  console.log(`as of ${today.toISOString().slice(0, 10)}`);
  console.log("state private-foundations accepting date rolling text-only(text+none)");
  for (const r of [...rows.values()].sort((a, b) => b.accepting - a.accepting)) console.log(`${r.state} ${r.total} ${r.accepting} ${r.date} ${r.rolling} ${r.text + r.none}`);
  console.log(`ALL ${tot.total} ${tot.accepting} ${tot.date} ${tot.rolling} ${tot.text + tot.none} (text ${tot.text}, none ${tot.none}; method ${tot.method}, deadline-only ${tot.deadline}, both ${tot.both})`);
}

const cardsFile = arg("--cards");
if (cardsFile) {
  const p = { mission: "x", keywords: [], has501c3: "Yes", budgetBand: "$50k to $250k", canCostShare: true, categories: [], includeForecasted: true, minDaysLeft: 0, today } as Profile;
  const cards = rankFoundationLists(listed.map((x) => x.rec), p, "OH", [], null).acc
    .map((e) => ({ key: e.key, title: e.title, side: e.side, notice: e.notice, links: e.links, rows: e.rows, grants: e.grants, facts: e.facts, deadlineKind: e.deadlineKind }));
  writeFileSync(cardsFile, JSON.stringify(cards));
  console.error(`wrote ${cards.length} cards to ${cardsFile}`);
}
