// Review what funders posted: list the pending submissions, approve or reject one, and export the approved ones.
// Run from web/ on your own machine (never in CI), with the service key in your environment, never in a file:
//
//   SUPABASE_SERVICE_ROLE_KEY=... npm run review-posted -- list
//   npm run review-posted -- approve <id> ["note"]
//   npm run review-posted -- reject <id> ["note"]
//   npm run review-posted -- prune         (deletes rejected rows and pending ones older than 60 days)
//   npm run review-posted -- export        (writes ../data/posted.json: approved rows whose deadline hasn't passed)
//
// There is no admin role on the site, so this is the gate: only whoever holds the service key can read the table.
// The contact email is printed here for the Grant Matcher team and is never written to the export. Sends nothing.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { exportApproved, type SubmissionRow } from "../src/posting";

const BASE = (process.env.SUPABASE_URL ?? "https://lthfecwgvpekrjjqszof.supabase.co").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const headers = { Authorization: `Bearer ${KEY}`, apikey: KEY, "Content-Type": "application/json" };
const show = (s: unknown) => String(s ?? "").replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, " "); // no terminal escapes from a stranger's text

async function rows(query: string): Promise<SubmissionRow[]> {
  const r = await fetch(`${BASE}/rest/v1/submissions?${query}`, { headers });
  if (!r.ok) throw new Error(`read failed: HTTP ${r.status}`);
  return (await r.json()) as SubmissionRow[];
}

async function decide(id: string, status: "approved" | "rejected", note: string) {
  if (!UUID.test(id)) throw new Error("Give the submission's id (from `list`).");
  const r = await fetch(`${BASE}/rest/v1/submissions?id=eq.${id}&status=eq.pending`, {
    method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ status, reviewed_at: new Date().toISOString(), reviewer_note: note.slice(0, 500) || null }),
  });
  if (!r.ok) throw new Error(`update failed: HTTP ${r.status}`);
  const changed = (await r.json()) as unknown[];
  console.log(changed.length ? `${status}: ${id}` : "Nothing changed: no pending submission has that id.");
}

async function main() {
  const [cmd, id, ...rest] = process.argv.slice(2);
  if (!KEY) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY in your environment first.");
  if (cmd === "list") {
    const pending = await rows("status=eq.pending&order=created_at.asc&limit=200");
    if (!pending.length) console.log("Nothing pending.");
    for (const p of pending) {
      console.log(`\n${p.id}  ${show(p.created_at)}${p.flags?.length ? `  CHECK: ${p.flags.join(", ")}` : ""}`);
      console.log(`  ${show(p.program_name)} by ${show(p.org_name)} (${show(p.support_kind)})`);
      console.log(`  site ${show(p.org_website)}\n  apply ${show(p.apply_url)}`);
      console.log(`  funds: ${show(p.funds)}\n  who: ${show(p.who_can_apply)} | types ${p.org_types.map(show).join(", ")} | states ${p.states.map(show).join(" ")} ${show(p.counties)}`);
      console.log(`  award ${p.award_min ?? "?"} to ${p.award_max ?? "?"} | ${p.rolling ? "rolling" : `deadline ${show(p.deadline)}`} | contact (team only): ${show(p.contact_email)}`);
    }
  } else if (cmd === "approve" || cmd === "reject") {
    await decide(id, cmd === "approve" ? "approved" : "rejected", rest.join(" "));
  } else if (cmd === "prune") {
    const old = new Date(Date.now() - 60 * 864e5).toISOString();
    for (const q of ["status=eq.rejected", "status=eq.pending&created_at=lt." + encodeURIComponent(old)]) {
      const r = await fetch(`${BASE}/rest/v1/submissions?${q}`, { method: "DELETE", headers });
      if (!r.ok) throw new Error(`prune failed: HTTP ${r.status}`);
    }
    console.log("Pruned rejected and stale pending submissions.");
  } else if (cmd === "export") {
    const out = exportApproved(await rows("status=eq.approved&order=created_at.asc&limit=1000"));
    const file = fileURLToPath(new URL("../../data/posted.json", import.meta.url));
    writeFileSync(file, JSON.stringify({ made_at: new Date().toISOString().slice(0, 10), records: out }, null, 1) + "\n");
    console.log(`Wrote ${out.length} posting${out.length === 1 ? "" : "s"} to data/posted.json. Commit it to publish.`);
  } else {
    console.log("Usage: npm run review-posted -- list | approve <id> [note] | reject <id> [note] | prune | export");
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : "failed"); process.exit(1); });
