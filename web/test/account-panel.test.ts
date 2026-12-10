// The Account panel (web/src/accountpanel.tsx). The tests run in node with no DOM library, so, like the other page tests here,
// they read the source for what a keyboard or screen reader user relies on, and check the copy itself.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACCOUNT_DELETE_ASK, accountDeleteWhat, ACCOUNT_DELETED, planRows, PRO_EMAIL_LINE, SAVE_LINE, YES } from "../src/plancopy";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const panel = src("accountpanel.tsx");
const app = src("app.tsx");

describe("the Account panel", () => {
  it("replaces the band's separate buttons with one Account button, and keeps Sign in when signed out", () => {
    // the masthead's links, shown in the SBR top bar (and in the plain masthead inside ETO's frame)
    const band = app.slice(app.indexOf("const mastLinks = ("), app.indexOf("{firstRun ? ("));
    expect(band).toContain("<AccountPanel ");
    expect(band).toContain('<IconUser /><span class="sign-word">Sign in</span></button>');
    expect(band).not.toMatch(/>Sign out<|>Manage plan<|>Upgrade<|account-email/);
    expect(panel).toContain('aria-haspopup="dialog" onClick={open}><IconUser />Account</button>');
  });

  it("is a labelled modal dialog: focus goes in, Escape closes it, and focus comes back to the button", () => {
    expect(panel).toContain('<dialog ref={dialog} class="signin account-panel" aria-labelledby="account-title" onClose={closed}');
    expect(panel).toContain('<h2 id="account-title">Account</h2>');
    expect(panel).toContain("dialog.current?.showModal?.()");
    expect(panel).toMatch(/const closed = \(\) => \{[\s\S]*?button\.current\?\.focus\(\)/);
  });

  it("holds the email, plan, Manage plan or Upgrade, saving, email, Delete my account and Sign out", () => {
    for (const s of ["Signed in as", "{p.plan}", ">Manage plan</button>", ">Upgrade</button>", "{p.children}", ">Delete my account</button>", ">Sign out</button>"]) {
      expect(panel, s).toContain(s);
    }
    const inPanel = app.slice(app.indexOf("<AccountPanel "), app.indexOf("</AccountPanel>"));
    expect(inPanel).toContain("<SyncNote ");
    expect(inPanel).toContain("<WeeklyEmail ");
    expect(inPanel).toContain('headingId="account-plan-h"');
    expect(inPanel).toContain("{PRO_EMAIL_LINE}");
    // They are no longer in the results column, so each shows once.
    const main = app.slice(app.indexOf("</AccountPanel>"));
    expect(main).not.toMatch(/<SyncNote |<WeeklyEmail /);
  });

  it("leaves out plan, saving, email and Delete inside ETO's page", () => {
    expect(panel).toMatch(/\{p\.embedded \? null : \(\s*<>\s*\{p\.plan\}/);
    expect(app).toMatch(/\{embedded \? null : \(\s*<>\s*<SyncNote /);
  });

  it("asks before deleting: a second, deliberate press, with what goes and that it can't be undone", () => {
    expect(panel).toContain('<div class="guard" role="group" aria-labelledby="delete-ask" aria-describedby="delete-what">');
    expect(panel).toContain(">Keep my account</button>");
    expect(panel).toContain('"Delete my account for good"');
    expect(panel).toContain("keep.current?.focus()"); // the safe choice takes focus first
    expect(ACCOUNT_DELETE_ASK).toBe("Delete your account for good?");
    for (const paid of [false, true]) {
      const what = accountDeleteWhat(paid);
      expect(what).toMatch(/account and sign-in/);
      expect(what).toMatch(/profile/);
      expect(what).toMatch(/email and reminder settings/);
      expect(what).toMatch(/Payment records stay with Stripe/);
      expect(what).toMatch(/This can't be undone\.$/);
    }
    expect(accountDeleteWhat(true)).toContain("Your paid plan is cancelled now");
    expect(accountDeleteWhat(false)).not.toContain("paid plan");
  });

  it("lets free accounts save, and says what saving does in one plain line", () => {
    expect(SAVE_LINE).toBe("Keeps your profile and shortlist on any device you sign in on.");
    const sync = src("accountsync.tsx");
    expect(sync).toContain(">Save to my account</button>");
    expect(sync).toContain("<p>{SAVE_LINE}</p>");
    expect(sync).not.toMatch(/if \(!p\.ws\?\.paid\) return null|!w\.paid \|\| !w\.on/);
    expect(app).toContain("enabled: !embedded && !!email,");
    expect(planRows().find((r) => r.id === "free")!.saved).toBe(YES);
    expect(planRows().find((r) => r.id === "none")!.saved).not.toBe(YES);
  });

  it("keeps the weekly email and every-deadline reminders as Pro's", () => {
    expect(PRO_EMAIL_LINE).toMatch(/weekly email[\s\S]*every deadline[\s\S]*come with Pro\./);
  });

  it("writes no em dash", () => {
    for (const s of [SAVE_LINE, ACCOUNT_DELETE_ASK, accountDeleteWhat(true), accountDeleteWhat(false), ACCOUNT_DELETED, PRO_EMAIL_LINE, panel]) {
      expect(s).not.toContain(String.fromCharCode(0x2014));
    }
  });
});
