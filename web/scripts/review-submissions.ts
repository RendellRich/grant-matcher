// Review what funders posted: list the pending submissions, approve or reject one, take an approved posting down, answer
// removal requests, tidy up, and export the approved ones.
// Run from web/ on your own machine (never in CI), with the service key in your environment, never in a file:
//
//   SUPABASE_SERVICE_ROLE_KEY=... npm run review-posted -- list            (pending count, counts per caller, then each posting)
//   npm run review-posted -- approve <id> ["note"]
//   npm run review-posted -- reject <id> ["note"]
//   npm run review-posted -- list-approved                                 (id, program, organization)
//   npm run review-posted -- remove <id> ["note"]                          (takes an approved posting down; export again to publish)
//   npm run review-posted -- list-removals | removal-done <id> | removal-dismiss <id>
//   npm run review-posted -- removal-done <id> "<who checked>" "<how it was checked>"   (a card's correction or removal)
//   npm run review-posted -- prune         (deletes rejected rows and pending ones older than 60 days, and closed removal
//                                           requests, except acted-on card requests, kept as the record of the check;
//                                           the database clears contact emails, caller hashes and a card request's typed
//                                           reason nightly after 90 days)
// A card's request (docs/corrections.md) changes nothing here: this script never writes data/suppressed.json.
//   npm run review-posted -- export        (writes ../data/posted.json: approved rows whose deadline hasn't passed and that
//                                           still pass the public-field rules)
//
// There is no admin role on the site, so this is the gate: only whoever holds the service key can read the tables.
// The contact email is printed here for the Grant Matcher team and is never written to the export. Sends nothing.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DECISIONS, exportApproved, LISTING_ASKS, passesGate, type ListingAsk, type SubmissionRow } from "../src/posting";

const BASE = (process.env.SUPABASE_URL ?? "https://lthfecwgvpekrjjqszof.supabase.co").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const headers = { Authorization: `Bearer ${KEY}`, apikey: KEY, "Content-Type": "application/json" };
const show = (s: unknown) => String(s ?? "").replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, " "); // no terminal escapes from a stranger's text

async function rows<T = SubmissionRow>(table: string, query: string): Promise<T[]> {
  const r = await fetch(`${BASE}/rest/v1/${table}?${query}`, { headers });
  if (!r.ok) throw new Error(`read failed: HTTP ${r.status}`);
  return (await r.json()) as T[];
}

/** Moves one row from one status to another; it only touches a row that is in the expected status. */
async function setStatus(table: string, id: string, from: string, patch: Record<string, unknown>, done: string) {
  if (!UUID.test(id)) throw new Error("Give the row's id (from `list`, `list-approved` or `list-removals`).");
  const r = await fetch(`${BASE}/rest/v1/${table}?id=eq.${id}&status=eq.${from}`, {
    method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ ...patch, reviewed_at: new Date().toISOString() }),
  });
  const hint = r.status === 400 && table === "removal_requests" ? `. A card request needs who checked and how: removal-done <id> "<who>" "<how>"` : "";
  if (!r.ok) throw new Error(`update failed: HTTP ${r.status}${hint}`);
  console.log(((await r.json()) as unknown[]).length ? `${done}: ${id}` : `Nothing changed: no ${from} row has that id.`);
}

async function main() {
  const [cmd, id, ...rest] = process.argv.slice(2);
  if (!KEY) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY in your environment first.");
  const note = rest.join(" ").slice(0, 500) || null;
  if (cmd === "list") {
    const pending = await rows("submissions", "status=eq.pending&order=created_at.asc&limit=1000");
    console.log(`${pending.length} pending.`);
    const by = new Map<string, number>();
    for (const p of pending) by.set(show(p.ip_hash).slice(0, 8), (by.get(show(p.ip_hash).slice(0, 8)) ?? 0) + 1);
    if (by.size) console.log("By caller (hash prefix): " + [...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", "));
    for (const p of pending.slice(0, 200)) {
      console.log(`\n${p.id}  ${show(p.created_at)}  caller ${show(p.ip_hash).slice(0, 8)}${p.flags?.length ? `  CHECK: ${p.flags.join(", ")}` : ""}`);
      console.log(`  ${show(p.program_name)} by ${show(p.org_name)} (${show(p.support_kind)})`);
      console.log(`  site ${show(p.org_website)}\n  apply ${show(p.apply_url)}`);
      console.log(`  funds: ${show(p.funds)}\n  who: ${show(p.who_can_apply)} | types ${p.org_types.map(show).join(", ")} | states ${p.states.map(show).join(" ")} ${show(p.counties)}`);
      console.log(`  award ${p.award_min ?? "?"} to ${p.award_max ?? "?"} | ${p.rolling ? "rolling" : `deadline ${show(p.deadline)}`} | contact (team only): ${show(p.contact_email)}`);
    }
  } else if (cmd === "list-approved") {
    const ok = await rows("submissions", "status=eq.approved&order=created_at.asc&limit=1000");
    console.log(`${ok.length} approved.`);
    for (const p of ok) console.log(`${p.id}  ${show(p.program_name)}  |  ${show(p.org_name)}  |  ${p.rolling ? "rolling" : show(p.deadline)}`);
  } else if (cmd === "approve" || cmd === "reject" || cmd === "remove") {
    const d = DECISIONS[cmd];
    // A removed posting keeps a "removed: " note: the database refuses the same program again, and prune keeps the row.
    const prefix = "notePrefix" in d ? d.notePrefix : "";
    await setStatus("submissions", id, d.from, { status: d.to, reviewer_note: prefix + (note ?? "") || null }, d.done);
  } else if (cmd === "list-removals") {
    const reqs = await rows<Record<string, string>>("removal_requests", "status=eq.pending&order=created_at.asc&limit=200");
    console.log(`${reqs.length} removal request${reqs.length === 1 ? "" : "s"} pending. Find the posting with list-approved, then \`remove <id>\`, then \`removal-done <request id>\`.`);
    // Anyone can send a request, so check the sender looks like the funder before removing anything.
    const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
    for (const q of reqs) {
      const mail = show(q.contact_email).split("@")[1]?.toLowerCase() ?? "", site = host(q.org_website);
      if (q.request_type && q.request_type !== "posting") { // from a funder's card (docs/corrections.md)
        console.log(`
${q.id}  ${show(q.created_at)}  ${show(LISTING_ASKS[q.request_type as ListingAsk])}
  ${show(q.org_name)}  EIN ${show(q.ein) || "none given"}
  what: ${show(q.reason)}
  contact (team only): ${show(q.contact_email)}
  CHECK: the EIN was filled in from the card and proves nothing. Find the organization's own public site yourself; is ${mail || "(no domain)"} its domain, or does the site say the same?`);
        continue;
      }
      const same = Boolean(mail && site && (mail === site || mail.endsWith(`.${site}`) || site.endsWith(`.${mail}`)));
      console.log(`\n${q.id}  ${show(q.created_at)}  ${same ? "email domain matches the site" : "CHECK: email domain does not match the site"}\n  ${show(q.program_name)}\n  site ${show(q.org_website)}\n  apply ${show(q.apply_url)}\n  reason: ${show(q.reason)} | contact (team only): ${show(q.contact_email)}`);
    }
  } else if (cmd === "removal-done" || cmd === "removal-dismiss") {
    // Who checked and how: the database refuses to close a card's request as done without both.
    const [by, ...how] = rest;
    const checked = cmd === "removal-done" && by && how.length ? { verified_by: by.slice(0, 100), verified_note: how.join(" ").slice(0, 500) } : {};
    await setStatus("removal_requests", id, "pending", { status: cmd === "removal-done" ? "done" : "dismissed", ...checked }, cmd);
  } else if (cmd === "prune") {
    const ago = (days: number) => encodeURIComponent(new Date(Date.now() - days * 864e5).toISOString());
    const steps: [string, string, string, Record<string, unknown> | null][] = [
      // Rejected rows go; rows taken down after approval stay (their note starts "removed:") so the same program can't be posted again.
      ["submissions", `status=eq.rejected&or=${encodeURIComponent("(reviewer_note.is.null,reviewer_note.not.like.removed:*)")}`, "DELETE", null],
      ["submissions", `status=eq.pending&created_at=lt.${ago(60)}`, "DELETE", null],
      ["removal_requests", `status=neq.pending&reviewed_at=lt.${ago(60)}&or=(request_type.eq.posting,status.eq.dismissed)`, "DELETE", null],
      ["removal_requests", `status=eq.pending&created_at=lt.${ago(60)}`, "DELETE", null],
    ];
    for (const [table, q, method, body] of steps) {
      const r = await fetch(`${BASE}/rest/v1/${table}?${q}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) throw new Error(`prune failed: HTTP ${r.status}`);
    }
    console.log(`Pruned: rejected and stale pending submissions deleted, closed removal requests deleted (acted-on card requests kept).`);
  } else if (cmd === "export") {
    const approved = await rows("submissions", "status=eq.approved&order=created_at.asc&limit=1000");
    const out = exportApproved(approved);
    const held = approved.filter((r) => !passesGate(r) && (r.rolling || (r.deadline ?? "") >= new Date().toISOString().slice(0, 10)));
    for (const r of held) console.log(`Held back by the public-field rules: ${r.id} ${show(r.program_name)}. Remove or fix it.`);
    const file = fileURLToPath(new URL("../../data/posted.json", import.meta.url));
    writeFileSync(file, JSON.stringify({ made_at: new Date().toISOString().slice(0, 10), records: out }, null, 1) + "\n");
    console.log(`Wrote ${out.length} posting${out.length === 1 ? "" : "s"} to data/posted.json. Commit it to publish.`);
  } else {
    console.log("Usage: npm run review-posted -- list | approve <id> | reject <id> | list-approved | remove <id> | list-removals | removal-done <id> | removal-dismiss <id> | prune | export");
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : "failed"); process.exit(1); });
