// How many "Funders to approach" each state has, for a profile with no key words or cities (so only the rules that
// don't depend on a profile apply: src/prospects.ts prospectFor). Reads the per-state files of the foundation refresh
// (foundations-XX.json.gz and community-XX.json.gz from the data-latest release, or tidied .json copies), and writes nothing.
// It applies no website-call (_cycle) or company-place (_corp) exclusions, which the site adds when it loads a state.
//
//   node count-prospects.js <dir with the *.json.gz files> [--json]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { prospectFor } from "../src/prospects";
import type { FoundationRec } from "../src/score";

const dir = process.argv[2];
if (!dir) { console.error("usage: count-prospects <dir>"); process.exit(1); }
const profile = { keywords: [], budgetBand: "$50k to $250k", has501c3: "Yes" as const, fiscalSponsor: false, today: new Date(), state: "" };

const states = new Set(readdirSync(dir).map((f) => f.match(/^(?:foundations|community)-([A-Z]{2})\.json(?:\.gz)?$/)?.[1]).filter(Boolean) as string[]);
const distinct = new Set<string>(); // a foundation that gives in several states is a prospect in each, but is one foundation
const rows: { state: string; records: number; prospects: number; open: number; closed: number; website: number; bytes: number }[] = [];
for (const st of [...states].sort()) {
  const byEin = new Map<string, FoundationRec>();
  let bytes = 0;
  for (const prefix of ["foundations", "community"]) {
    const gz = existsSync(join(dir, `${prefix}-${st}.json.gz`));
    const file = join(dir, `${prefix}-${st}.json${gz ? ".gz" : ""}`);
    try { bytes += statSync(file).size; } catch { continue; }
    const raw = readFileSync(file);
    for (const r of JSON.parse((gz ? gunzipSync(raw) : raw).toString("utf8")).foundations as FoundationRec[]) {
      r.kind = r.kind || (prefix === "foundations" ? "Private foundation" : r.kind);
      byEin.set(String(r.ein), r);
    }
  }
  let prospects = 0, open = 0, closed = 0, website = 0;
  for (const r of byEin.values()) {
    const x = prospectFor(r, { ...profile, state: st }, st, [], "");
    if (!x) continue;
    prospects += 1;
    distinct.add(String(r.ein));
    if (x.check.some((c) => /preselected|unsolicited|isn't taking/.test(c))) closed += 1; else open += 1;
    if (typeof r.website === "string" && /\./.test(r.website) && !/\s|@/.test(r.website)) website += 1;
  }
  rows.push({ state: st, records: byEin.size, prospects, open, closed, website, bytes });
}
if (process.argv.includes("--json")) console.log(JSON.stringify(rows));
else {
  console.log("state records prospects not-flagged flagged-closed with-website file-MB");
  for (const r of rows) console.log(`${r.state} ${r.records} ${r.prospects} ${r.open} ${r.closed} ${r.website} ${(r.bytes / 1e6).toFixed(2)}`);
  const sum = (k: "records" | "prospects" | "open" | "closed" | "website" | "bytes") => rows.reduce((a, r) => a + r[k], 0);
  console.log(`DISTINCT foundations that are a prospect in at least one state: ${distinct.size}`);
  console.log(`ALL ${sum("records")} ${sum("prospects")} ${sum("open")} ${sum("closed")} ${sum("website")} ${(sum("bytes") / 1e6).toFixed(1)}`);
}
