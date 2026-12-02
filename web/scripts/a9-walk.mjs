// The A9 keyboard walk (docs/a9-walk-2026-12-01.md): visitor, free sign-in, the payment step, a cancelled return, the late
// and the active plan, the no-model button, Plans, Privacy and Terms at 320px in light and dark. After every billing press
// it records what has keyboard focus and fails the walk if that is the page body.
//
// NOT wired into npm and NOT run by CI. It needs Playwright (not a dependency of this project) and a running copy of the site:
//   cd web && mkdir -p public && cp -r test-data public/data      (test-data is made by python -m grantmatch.export_web)
//   npx vite --port 5199 --strictPort                             (in another terminal)
//   npm i --no-save playwright && node scripts/a9-walk.mjs        (or paste walk() into a Playwright MCP browser_run_code call)
// It stubs the Supabase sign-in, search and billing endpoints and the matching model in the browser, so it makes no real
// payment, sends no email and never asks the real billing function for a checkout. Test mode only.
import { pathToFileURL } from "node:url";

export async function walk(page, base = "http://localhost:5199/grant-matcher/") {
  const log = [];
  const bad = [];
  const note = (k, v) => log.push([k, v]);
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  let reason = "visitor", billMode = "fail", embedCalls = 0, verifyBody = null, otpCalls = 0;
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
  const preflight = (r) => r.request().method() === "OPTIONS" && r.fulfill({ status: 204, headers: cors });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  await page.route("**/functions/v1/search", (r) => {
    if (preflight(r)) return;
    if ((r.request().postData() || "").includes('"event"')) return json(r, {});
    return json(r, reason === "full" ? { access: "full", files: {}, plan: "pro" }
      : { access: "preview", reason: reason === "free" ? "free" : "visitor", counts: { fdn: { strong: 3, possible: 40 } }, source: "fdn", lists: {}, plan: null });
  });
  await page.route("**/functions/v1/billing", (r) => {
    if (preflight(r)) return;
    const b = JSON.parse(r.request().postData() || "{}");
    log.push(["billing call", b]);
    if (b.action === "status") return json(r, { plan: "pro", status: "active", billing: { interval: "month", amount: 3900, currency: "usd", founding: false, renewsAt: "2027-01-02T00:00:00Z", endsAt: null, changeBooked: false } });
    return billMode === "fail" ? json(r, { error: "Paid plans aren't open yet." }, 503) : json(r, { url: `${base}stripe-stub.html` });
  });
  await page.route("**/stripe-stub.html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<h1>Stripe stub (test mode, no payment)</h1>" }));
  await page.route("**/auth/v1/settings", (r) => json(r, { external: { google: false } }));
  await page.route("**/auth/v1/otp**", (r) => { if (preflight(r)) return; otpCalls++; return json(r, {}); });
  await page.route("**/auth/v1/verify**", (r) => {
    if (preflight(r)) return;
    verifyBody = JSON.parse(r.request().postData() || "{}");
    const now = Math.floor(Date.now() / 1000);
    return json(r, { access_token: "aaa.bbb.ccc", token_type: "bearer", expires_in: 36000, expires_at: now + 36000, refresh_token: "rrr",
      user: { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "tester@example.org", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" } });
  });
  // The matching model: the first ask fails (so the page says "Matched by key words only"), the next one works.
  await page.route("**/src/embed.ts*", (r) => r.fulfill({ status: 200, contentType: "text/javascript",
    body: "let n = 0; export function embedMission() { n++; return n === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(new Array(384).fill(0.01)); }" }));

  const active = () => page.evaluate(() => { const a = document.activeElement; return a === document.body ? "BODY" : `${a.tagName.toLowerCase()}${a.id ? "#" + a.id : ""} "${(a.textContent || a.value || "").trim().slice(0, 40)}"`; });
  const tabTo = async (sel, max = 90) => { for (let i = 0; i < max; i++) { if (await page.evaluate((s) => document.activeElement && document.activeElement.matches(s), sel)) return i; await page.keyboard.press("Tab"); } throw new Error("never reached " + sel); };
  const check = async (label) => { const a = await active(); note(label, a); if (a === "BODY") bad.push(label); };
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, " "), sel);
  const live = () => page.evaluate(() => document.getElementById("gm-live").textContent);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const hasResend = () => page.evaluate(() => [...document.querySelectorAll("dialog button")].some((b) => /Send a new code/.test(b.textContent)));

  // 1. visitor -> Sign in, by keyboard (a clean browser: no saved sign-in)
  await page.goto(base); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(base); await page.waitForTimeout(1500);
  note("top line", await text(".lede"));
  note("live region role", await page.evaluate(() => [document.getElementById("gm-live").getAttribute("role"), document.getElementById("gm-live").getAttribute("aria-live")]));
  await tabTo("button.sign-in"); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  note("sign-in legal links (text, px high)", await page.evaluate(() => [...document.querySelectorAll("dialog.signin .legal-link")].map((a) => a.textContent.trim() + " " + Math.round(a.getBoundingClientRect().height))));
  await tabTo("#signin-email"); await page.keyboard.type("tester@example.org"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  await check("after email submit");
  note("resend shown at 0s", await hasResend());
  await page.clock.fastForward(61000); await page.waitForTimeout(400);
  note("resend shown at 61s", await hasResend()); note("live after 60s", await live());
  await tabTo("dialog .signin-alt button"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  await check("after Send a new code"); note("otp calls", otpCalls); note("live after resend", await live());
  await tabTo("#signin-code"); await page.keyboard.type(" 123-456 "); await page.keyboard.press("Enter"); await page.waitForTimeout(900);
  note("code sent to verify", verifyBody && verifyBody.token);
  reason = "free"; await page.waitForTimeout(1500);
  await check("after signed in (dialog closed)");

  // 2. free account: Upgrade -> payment step -> Not now -> Go to payment (error, then success)
  note("lock heading", await text(".lock h3")); note("lock text", await text(".lock p"));
  await page.focus(".account button:first-of-type"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  await check("after Upgrade press"); note("payment step", await text(".pay-step"));
  note("Go to payment height px", await page.evaluate(() => Math.round(document.querySelector(".pay-step .btn").getBoundingClientRect().height)));
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  await check("after Not now");
  await page.focus(".account button:first-of-type"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  await check("after Go to payment (billing refused)"); note("live", await live());
  billMode = "ok";
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
  note("left for (stub)", page.url());
  note("checkout calls (1 refused + 1 sent; the double press made one)", log.filter((l) => l[0] === "billing call" && l[1].action === "checkout").length);

  // 3. back from Stripe: cancelled, late plan, active plan
  await page.goto(base + "?checkout=cancelled"); await page.waitForTimeout(2500);
  await check("cancelled return, signed in"); note("note", await text("#your-plan-h + p")); note("live", await live());
  await page.goto(base + "?upgraded=1"); await page.waitForTimeout(1500);
  for (let i = 0; i < 14; i++) { await page.clock.runFor(3100); await page.waitForTimeout(250); }
  await check("late plan (still free after about 30s)"); note("note", await text("#your-plan-h + p"));
  reason = "free"; await page.goto(base + "?upgraded=1"); await page.waitForTimeout(1200); reason = "full";
  for (let i = 0; i < 3; i++) { await page.clock.runFor(3100); await page.waitForTimeout(400); }
  await check("plan active"); note("section", await page.evaluate(() => document.querySelector("#your-plan-h").parentElement.innerText.replace(/\s+/g, " ")));

  // 4. the matching model: first ask fails -> key words only note -> its button works -> focus must not fall to the body
  reason = "free"; await page.goto(base); await page.waitForTimeout(2000);
  await page.focus('textarea[id$="mission"]'); await page.keyboard.press("Control+A"); await page.keyboard.type("We run a free reading program for children in Tampa.");
  await page.getByRole("button", { name: /Update matches/ }).first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
  note("no-model note", await text(".no-model"));
  note("no-model button height px", await page.evaluate(() => Math.round(document.querySelector(".no-model .btn").getBoundingClientRect().height)));
  await page.focus(".no-model .btn"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  await check("after the model button (it works)"); note("no-model note gone", await page.evaluate(() => !document.querySelector(".no-model")));

  // 5. Plans at 320px: table, stacked, Choose by keyboard, Back
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(base); await page.waitForTimeout(2000);
  await tabTo(".lock a.link-btn"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  await check("Plans opened"); note("plans overflow px", await overflow());
  note("plans table", await page.evaluate(() => ({ caption: !!document.querySelector(".plans-table caption"), colHeaders: document.querySelectorAll('.plans-table th[scope="col"]').length, rowHeaders: document.querySelectorAll('.plans-table th[scope="row"]').length, stacked: getComputedStyle(document.querySelector(".plans-table tbody tr")).display })));
  note("paid rows", await page.evaluate(() => [...document.querySelectorAll(".plans-table tbody tr")].slice(2).map((r) => r.innerText.replace(/\s+/g, " "))));
  await tabTo(".plan-choose .btn"); await page.keyboard.press("Enter"); await page.waitForTimeout(900);
  await check("after Choose on the Plans page"); note("payment step", await text(".pay-step"));
  await page.goto(base + "#/plans"); await page.waitForTimeout(700);
  await tabTo("a.post-back"); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  await check("after Back from Plans");

  // 6. Privacy, Terms and Plans at 320px, light and dark
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const route of ["privacy", "terms", "plans"]) {
      await page.goto(`${base}#/${route}`); await page.waitForTimeout(600);
      const r = await page.evaluate(() => ({ h1: document.querySelector("main h1")?.textContent, focusIsH1: document.activeElement === document.querySelector("main h1"), blanks: [...document.querySelectorAll("mark.placeholder")].map((x) => x.textContent) }));
      note(`${route} ${scheme} @320`, { ...r, overflowPx: await overflow() });
      if (!r.focusIsH1) bad.push(`${route} ${scheme}: h1 not focused`);
    }
  }

  // 7. signed out, back from a cancelled payment: the note takes focus
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(base); await page.evaluate(() => localStorage.clear());
  await page.goto(base + "?checkout=cancelled"); await page.waitForTimeout(2500);
  await check("cancelled return, signed out"); note("note", await text(".note"));

  note("FAILED CHECKS (focus on the body)", bad);
  return log;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const log = await walk(page, process.env.A9_BASE);
  for (const [k, v] of log) console.log(k, JSON.stringify(v));
  await browser.close();
  process.exit(log.at(-1)[1].length ? 1 : 0);
}
