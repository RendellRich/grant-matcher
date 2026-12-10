import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { SyncNote, useAccountSync } from "./accountsync";
import { AccountPanel } from "./accountpanel";
import { PlanNote } from "./plannote";
import { MeterNotice } from "./meternotice";
import { ClientBar } from "./clients";
import { parseWorkspace, readOwnProfile, writeOwnProfile } from "./sync";
import { billing, clearUpgrade, currentSession, etoSignIn, isPaid, myWorkspace, openGrant, takeCancelledParam, takeSignInReturn, saveUpgrade, search, takeUpgradedParam, takeUpgradeParam, takeEmailOffParam, track, watchSession, type FileLink, type Gate, type Interval } from "./access";
import { announce } from "./announce";
import { onRestoredFromCache } from "./pageshow";
import { coverageFacts, heroLine } from "./coveragegen";
import { ACCOUNT_DELETED, CANCELLED, CONTACT_EMAIL, LOCK_PRICE, OPERATOR, CANCELLED_SIGNED_OUT, COMPARE_PLANS, GET_MODEL, GET_PRO_MONTH, GET_PRO_YEAR, GO_TO_PAYMENT, MISSION_HINT, MODEL_FAILED, MORE_WORD, NO_MODEL, FIRST_DOWNLOAD, FIRST_TIME, PHONE_LEDE, NOT_NOW, OPENING, PAID_WAIT, PAY_HEADING, PAY_LEAD, payLines, PLAN_LATE, sellableInterval, PLAN_ON, PLAN_NAME, problem, lockHeading, STRONG_WORD, VISITOR_LOCK, type PaidPlan, HIDE_CANNOT, METER_FULL_HEADING, meterFullText, meterLeft, OPEN_FAILED, OPEN_GONE, OPENING_GRANT, resetDay, showFull, showNotCounted, updatedLine, PRO_EMAIL_LINE } from "./plancopy";
import { FREE_SIZE } from "./server/preview";
import { canOpen, matchesShown, meterView } from "./lanes";
import {
  loadCounties, loadFunders, loadCountyMap, loadExamples, loadLinked, loadMeta, callsTally, floridaHeldTally, localTally, pausedNote, grantsPhrase, noCatalogNote, programsFile, shownSources,
  type Example, type Meta, type Source,
} from "./data";
import { embedMission, modelCached } from "./embed";
import {
  isNarrowed, narrow, NO_NARROW, profileNarrow, siteHref, SIZE_BANDS, type Entry, type Narrow, type SourceKey,
} from "./entries";
import { download, entriesCsv, toCsv, toIcs } from "./exports";
import { summariesFile } from "./summary";
import { exampleChips, exampleForm, focusExampleMenu, ProfileFormView } from "./form";
import { CoverageNote } from "./coverage";
import { Funders } from "./funderlist";
import { LocalProgramsView } from "./localprogramlist";
import { NcStubs } from "./ncstubs";
import { hideEmptyTabs, tabName } from "./tabs";
import { LOCAL_SHORT, LOCAL_TITLE, countTier, localRefocus, localTabGone, localTabHeld, localTakesFocus, rankLocalPrograms } from "./localprograms";
import { BLANK, expandCities, FOCUS_AREAS, ORG_TYPES, parseProfile, sameForm, STATE_NAMES, STATES, type ProfileForm } from "./profile";
import { federalEntries, isBlank, KINDS, queryText, rankFlorida, rankFoundationLists, resultTab, toProfile } from "./rank";
import {
  closeDate, fmtDate, scoreFederal, scoreFlorida,
  type FederalRec, type FloridaRec, type FoundationRec, type Profile,
} from "./score";
import { SignIn } from "./signin";
import { LegalLinks } from "./legallinks";
import { PostLinks, PostedView } from "./post";
import { postedFor, POSTED_TITLE, toScorerRec, type PostedRec } from "./posting";
import { EmailOff, WeeklyEmail } from "./weekly";
import { FreeProspectSection, ProspectSection } from "./prospectlist";
import { FunderPlaces } from "./funderplaceview";
import { rankProspects } from "./prospects";
import { countsByCounty, countyChoices, countyPhrase, countyWord, foundationsByCounty, programsOutside, stateChoices } from "./placefilter";
import { busyBtn, EntryView, IconAlert, IconChevron, IconDownload, IconMark, IconUser, RequiredNotice, ResultList, SearchBox, SearchCount, SearchFailed, TasteNote, ThemeToggle, type MarkAction, type TasteActions } from "./ui";
import { Chip, CountyMap, PopChip, profileCounties, Showing, Skeleton, useCountUp, type CountyShape } from "./live";
import { readable, type Funder } from "./funders";
import { cannotApply } from "./ready";
import { startsBlank } from "./startlink";
import { ASK_LEDE, PLAN_CARDS, WHO_RUNS_IT } from "./plancopy";
import { TopBar } from "./topbar";
import { embedParent, listen, loadedLabel, payloadFor, post, PROTOCOL, type Incoming, type LoadedFrom, type PipelineItem } from "./parent";
import { markNew, markOrgNew, newSince, strongKeys, type Fresh, type OrgSeen } from "./seen";
import {
  byDeadline, comingUp, deadline, dropSubmitted, dueText, daysUntil, listedNow, parseShortlist, setDue, setStage, shortlistIcs,
  STAGE_LABEL, STAGES, submittedKeys, toggle as toggleItem, type Item, type Listed, type Stage, reminderItems,
} from "./shortlist";
import { similarities, type VectorSet } from "./vectors";
import { searchCount, searchOrder, searchWords } from "./search";
import {
  arrangeByLikes, isTasteEmpty, likedRows, likeness, meanVector, NO_TASTE, parseTaste, tasteNote, TASTE_KEY, toggleHide, toggleLike, withoutHidden, type Taste,
} from "./taste";

const NOTICE = "This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.";
// The state tab is named for the profile's state: "Florida programs", "California programs".
// "District of Columbia" doesn't fit a phone's two-by-two tabs, so its short label is "DC".
const shortName = (k: string, state: string) => (k === "fl" ? (state === "District of Columbia" ? "DC" : state) : { fdn: "Foundations", acc: "Taking applications", fed: "Federal", shortlist: "Shortlist", loc: LOCAL_SHORT }[k] ?? k);
// A state with no state catalog but hand-kept county and city programs says "local", never just "programs".
const nouns = (state: string, localOnly = false): Record<SourceKey, [string, string, string]> => ({
  fl: localOnly ? [`${state} local programs`, `${state} local programs`, `${state} local program`]
    : [`${state} programs`, `${state} programs`, `${state} program`],
  fdn: ["Foundations", "foundations", "foundation"],
  acc: ["Foundations taking applications", "foundations taking applications", "foundation taking applications"],
  fed: ["Federal grants", "federal grants", "federal grant"],
});

type Loaded<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error" };

const n = (count: number, one: string, many: string) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

const NO_KEYS = new Set<string>();
const NO_PLACE = { state: "", county: "" }; // "": the profile's state, any county
// The federal tab's words when it has few or no matches. A federal grant needs a key word to be listed (score.ts LONG_SHOT_TOP).
const FED_FEW = "Small direct-service groups often have no strong federal matches: much federal money for local programs passes through state agencies first.";
const FED_NONE = "No federal grant matches this profile. A grant is listed only when it uses at least one of your key words or a related word.";
// A free account's list keeps its own-county programs even as long shots (server/preview.ts).
const OWN_COUNTY_TOO = "Programs for your own county follow, even long shots.";
const OWN_COUNTY_ONLY = "No strong or possible matches. Programs for your own county are listed anyway, with their scores.";
const AWAY = ["(another state)"]; // stands in for the profile's cities when ranking another state's lists
// A closed select changes on every arrow key (Windows), so a picked state is asked for once the choice rests.
const PICK_WAIT = 500;
type Links = Partial<Record<SourceKey, FileLink | null>>;
const ANSWER_WAIT = 15_000; // how long to wait for ETO before saying it didn't answer

function useShortlist() {
  const [items, setItems] = useState<Item[]>(() => {
    try { return parseShortlist(localStorage.getItem("gm-shortlist")); } catch { return []; }
  });
  const keys = useMemo(() => new Set(items.map((e) => e.key)), [items]);
  const done = useMemo(() => submittedKeys(items), [items]);
  const save = (next: Item[]) => {
    setItems(next);
    try { localStorage.setItem("gm-shortlist", JSON.stringify(next)); } catch { /* private mode: keep it for this visit */ }
  };
  return {
    items, keys, done,
    toggle: (e: Entry) => { if (!items.length) track("save_first"); save(toggleItem(items, e)); },
    stage: (key: string, s: Stage) => save(setStage(items, key, s)),
    due: (key: string, d: string) => save(setDue(items, key, d)),
    clear: () => { setItems([]); try { localStorage.removeItem("gm-shortlist"); } catch { /* */ } },
    replace: (next: Item[]) => save(next), // the account's copy (accountsync.tsx)
  };
}
type Shortlist = ReturnType<typeof useShortlist>;

/** "More like this" and "Not for us": kept in this browser only (taste.ts). */
function useTaste() {
  const [state, setState] = useState<Taste>(() => {
    try { return parseTaste(localStorage.getItem(TASTE_KEY)); } catch { return NO_TASTE; }
  });
  const latest = useRef(state);
  const save = (next: Taste) => {
    latest.current = next;
    setState(next);
    try {
      if (isTasteEmpty(next)) localStorage.removeItem(TASTE_KEY);
      else localStorage.setItem(TASTE_KEY, JSON.stringify(next));
    } catch { /* private mode: keep it for this visit */ }
  };
  return {
    state,
    like: (key: string) => save(toggleLike(latest.current, key)),
    hide: (key: string) => save(toggleHide(latest.current, key)),
    reset: () => save(NO_TASTE),
  };
}

export function App() {
  // Inside ETO's admin page (?embed=eto, framed by an allowed site), ETO keeps the profile and the pipeline,
  // and "Send to funding pipeline" takes the place of the shortlist.
  const parentOrigin = useMemo(() => embedParent(window.location, document.referrer, window.parent !== window), []);
  const embedded = parentOrigin !== null;
  const [pipeline, setPipeline] = useState<Map<string, PipelineItem>>(new Map());
  const [sending, setSending] = useState<Set<string>>(new Set());
  const sendingRef = useRef(sending);
  sendingRef.current = sending;
  const [sentNote, setSentNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(saving);
  savingRef.current = saving;
  const [saveResult, setSaveResult] = useState<{ ok: boolean; text: string } | null>(null);
  const sentTitles = useRef(new Map<string, string>());
  const fromParent = useRef(false); // set once ETO has sent its profile
  const etoProfile = useRef<ProfileForm | null>(null); // the profile ETO saved, to count matches for it only
  const [etoSeen, setEtoSeen] = useState<OrgSeen | null>(null); // ETO's shared New marks, when ETO sends them
  const countedRef = useRef(""); // the last strong keys sent to ETO, so each set is sent once
  const savedDraft = useRef<ProfileForm | null>(null); // the profile last sent to ETO to save
  const [sentNow, setSentNow] = useState<Set<string>>(new Set()); // sent during this visit: stay in view, marked
  // "Already in our pipeline" hides what ETO reported, not what was just sent, so a sent grant doesn't vanish.
  const pipelineToHide = useMemo(() => new Map([...pipeline].filter(([k]) => !sentNow.has(k))), [pipeline, sentNow]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [examples, setExamples] = useState<Record<string, Example> | null>(null);
  const [fed, setFed] = useState<Loaded<Source<FederalRec>>>({ state: "loading" });
  const [progs, setProgs] = useState<Record<string, Loaded<Source<FloridaRec>>>>({});
  const [fdn, setFdn] = useState<Record<string, Loaded<Source<FoundationRec>>>>({});
  // The search gate (access.ts): a preview for visitors and accounts past their free searches, links to the
  // data for everyone else. The data files load only from those links.
  const [gate, setGate] = useState<Gate>({ state: "idle" });
  const [gateFor, setGateFor] = useState<ProfileForm | null>(null); // the profile the gate answered
  const pressedFor = useRef<ProfileForm | null>(null); // the profile Update matches was last pressed for
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [etoNote, setEtoNote] = useState(""); // why ETO's automatic sign-in didn't happen
  // False until the saved sign-in has been read, so a signed-in visitor isn't asked to sign in while it loads.
  const [sessionKnown, setSessionKnown] = useState(false);
  const versions = useRef<Record<string, string>>({});
  useEffect(() => watchSession((e) => { setEmail(e); setSessionKnown(true); }), []);
  // Signing in on this page replaces the Sign in button the dialog opened from with the account's buttons, so focus would fall
  // to the page: put it on the results (only for a sign-in made here, never on page load).
  const wasSignedOut = useRef(false);
  useEffect(() => {
    if (!sessionKnown) return;
    if (!email) { wasSignedOut.current = true; return; }
    if (!wasSignedOut.current) return;
    wasSignedOut.current = false;
    const t = window.setTimeout(() => { if (document.activeElement === document.body || !document.activeElement?.isConnected) document.getElementById("results")?.focus(); }, 150);
    return () => window.clearTimeout(t);
  }, [email, sessionKnown]);
  // Billing: a plan picked on the pricing page waits through sign-in; then a payment step says what happens next and
  // only a press on its button goes to Stripe. Coming back from Stripe, the page asks again a few times until the
  // webhook has switched the plan on.
  const [billNote, setBillNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [billBusy, setBillBusy] = useState(false);
  const [recheck, setRecheck] = useState(0);
  const [payStep, setPayStep] = useState<{ plan: PaidPlan; interval: Interval; from: string } | null>(null);
  const pendingUpgrade = useRef(takeUpgradeParam());
  const upgraded = useRef(takeUpgradedParam());
  const cancelled = useRef(takeCancelledParam());
  const opener = useRef<Element | null>(null); // what had focus when the payment step opened, so Not now can return there
  const planHeading = useRef<HTMLHeadingElement>(null);
  const loneNote = useRef<HTMLParagraphElement>(null); // the billing note when there is no signed-in account to hold "Your plan"
  const payHeading = useRef<HTMLHeadingElement>(null);
  const focusPlan = useRef(false); // move focus to "Your plan" once it is on screen
  const [emailOffLink] = useState(takeEmailOffParam);
  const [goneNote, setGoneNote] = useState(false); // the account was just deleted from the Account panel
  const goneRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (goneNote && !email) goneRef.current?.focus(); }, [goneNote, email]);
  const [signInProblem] = useState(takeSignInReturn);
  /** Opens the payment step. Nothing leaves the page until the person presses Go to payment. */
  function upgrade(plan: PaidPlan = "pro", asked: Interval = "month", from = "lock") {
    const interval = sellableInterval(plan, asked); // ?upgrade=consultant&interval=year must show, and ask for, what is for sale
    if (!email) { pendingUpgrade.current = { plan, interval }; saveUpgrade({ plan, interval }); setSignInOpen(true); return; }
    opener.current = document.activeElement;
    setBillNote(null);
    setPayStep({ plan, interval, from });
  }
  // Back from Stripe can restore this page from the browser's cache with the payment button still busy.
  useEffect(() => onRestoredFromCache(() => setBillBusy(false)), []);
  async function goToPayment() {
    if (!payStep || billBusy) return;
    setBillBusy(true); setBillNote(null);
    const failed = await billing("checkout", payStep.plan, payStep.interval, payStep.from);
    if (failed) { setBillBusy(false); setBillNote({ ok: false, text: problem(failed) }); } // the button stays, so focus stays
  }
  function notNow() {
    setPayStep(null);
    window.requestAnimationFrame(() => {
      const back = opener.current instanceof HTMLElement && document.contains(opener.current) ? opener.current : document.getElementById("results");
      (back as HTMLElement | null)?.focus();
    });
  }
  async function managePlan() {
    if (billBusy) return;
    setBillBusy(true); setBillNote(null);
    const failed = await billing("portal");
    if (failed) { setBillBusy(false); setBillNote({ ok: false, text: problem(failed) }); }
  }
  useEffect(() => {
    const picked = pendingUpgrade.current;
    if (!picked || !sessionKnown) return;
    if (!email) { setSignInOpen(true); return; }
    setSignInOpen(false);
    pendingUpgrade.current = null;
    clearUpgrade();
    upgrade(picked.plan, picked.interval, "link");
  }, [email, sessionKnown]);
  // The Plans page asks for a plan with this event; the matcher stays mounted underneath it.
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ plan: PaidPlan; interval: Interval }>).detail;
      if (d) upgrade(d.plan, d.interval, "plans");
    };
    window.addEventListener("gm:upgrade", on);
    return () => window.removeEventListener("gm:upgrade", on);
  }, [email]);
  useEffect(() => {
    if (upgraded.current) { focusPlan.current = true; setBillNote({ ok: true, text: PAID_WAIT }); }
    else if (cancelled.current) { focusPlan.current = true; setBillNote({ ok: true, text: CANCELLED }); }
  }, []);
  // The one live region (index.html) says each billing message once; the visible note carries no role of its own.
  // With no sign-in on the page the cancelled note leaves out "Your free account still works", which isn't true of nobody.
  const shownNote = billNote && billNote.text === CANCELLED && sessionKnown && !email ? { ...billNote, text: CANCELLED_SIGNED_OUT } : billNote;
  useEffect(() => { if (billNote && (billNote.text !== CANCELLED || sessionKnown)) announce(shownNote!.text); }, [billNote, sessionKnown]);
  // After a payment, a cancel or a timeout, focus goes to the "Your plan" heading. The payment step takes it when it opens.
  useEffect(() => {
    if (payStep) window.requestAnimationFrame(() => payHeading.current?.focus());
  }, [payStep]);
  useEffect(() => {
    if (!focusPlan.current || !billNote) return;
    const target = planHeading.current ?? (sessionKnown && !email ? loneNote.current : null); // signed out on return: the note itself
    if (!target) return;
    focusPlan.current = false;
    target.focus();
  }, [billNote, email, sessionKnown, planHeading.current]);

  const [exampleKey, setExampleKey] = useState("literacy");
  const [loadedFrom, setLoadedFrom] = useState<LoadedFrom>("file");
  const [draft, setDraft] = useState<ProfileForm>(BLANK);
  // A new visitor is asked for their state instead of being handed Florida: the state boxes start on "Choose your state"
  // and a search waits until one is picked. The profile underneath still holds BLANK's default until then.
  const [statePicked, setStatePicked] = useState(false);
  const [applied, setApplied] = useState<ProfileForm>(BLANK);
  const [vector, setVector] = useState<number[] | null>(null);
  // The profile on screen is the person's own (searched with, or loaded from their account), not an example.
  const [ownProfile, setOwnProfile] = useState(false);
  const appliedRef = useRef<ProfileForm>(BLANK);
  const vectorRef = useRef<number[] | null>(null);
  const searched = useRef(false); // the person pressed Update matches this visit
  const fromAccount = useRef(false); // the account's saved profile is on screen; the example must not replace it
  const [busy, setBusy] = useState("");
  const [dl, setDl] = useState<{ loaded: number; total: number } | null>(null); // the model download, the first time
  const [showForm, setShowForm] = useState(false); // a blank profile asks in the band, unless the full form was asked for
  const [focusExamples, setFocusExamples] = useState(false); // "More examples" opened the full form: the menu there takes the focus
  useEffect(() => {
    if (!focusExamples || !showForm) return;
    window.requestAnimationFrame(() => { // the form is drawn by now; the phone and side copies share ids, so take the one on screen
      focusExampleMenu();
      setFocusExamples(false);
    });
  }, [focusExamples, showForm]);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");
  const [modelFailed, setModelFailed] = useState(false);
  // The model file is already in this browser (true), isn't (false), or not known yet (null): only false talks about a download.
  const [modelHere, setModelHere] = useState<boolean | null>(null);
  useEffect(() => { void modelCached().then(setModelHere); }, []);
  // Find grants or Update matches was pressed: once its results are in they take the screen (the effect after `updated`).
  const jump = useRef(false);

  const [fdnKinds, setFdnKinds] = useState<string[]>(KINDS);
  const [fdnPre, setFdnPre] = useState(false);
  const [flEar, setFlEar] = useState(false);
  // Filters narrow what is shown; they never change a score. The search words apply on every tab.
  const [q, setQ] = useState("");
  const [nar, setNar] = useState<Record<SourceKey, Narrow>>({ fed: NO_NARROW, fdn: NO_NARROW, acc: NO_NARROW, fl: NO_NARROW });
  const [filtersOpen, setFiltersOpen] = useState(false); // phones fold the filters under one button
  const [tab, setTab] = useState<string>("");
  // A tab the person picked since the search began stays when its result arrives (resultTab).
  const pickedTab = useRef(false);
  const pickTab = (k: string) => { pickedTab.current = true; setTab(k); };
  const tabFor = useRef<unknown>(null); // the result the tab was last chosen for
  const [order, setOrder] = useState<SourceKey[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const shortlist = useShortlist();
  const taste = useTaste();
  const hiddenKeys = useMemo(() => new Set(taste.state.hidden), [taste.state.hidden]);
  const [undoHide, setUndoHide] = useState<{ key: string; title: string } | null>(null);
  const tasteNoteRef = useRef<HTMLParagraphElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The profile column scrolls on its own and keeps Update matches in view: its height is the part of the
    // window below its top edge.
    const fit = () => {
      const el = panelRef.current;
      if (!el) return;
      const top = Math.max(0, el.getBoundingClientRect().top);
      el.style.setProperty("--panel-h", `${window.innerHeight - top}px`);
    };
    fit();
    const ro = new ResizeObserver(fit); // the band grows when the answer line changes
    ro.observe(document.body);
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("scroll", fit); window.removeEventListener("resize", fit); };
  }, []);

  // ---------- data ----------
  useEffect(() => {
    loadMeta().then(setMeta).catch(() => setMeta({ states: [] }));
    loadExamples().then((ex) => {
      setExamples(ex);
      if (fromParent.current || fromAccount.current) return; // ETO's or the account's profile came first
      // A paid account's own profile from the last visit opens instead of the example.
      const own = readOwnProfile();
      if (own && !embedded) {
        try {
          const f = parseProfile(JSON.stringify(own.form));
          setDraft(f); setApplied(f); setVector(own.vector); setExampleKey(""); setLoadedFrom("account"); setOwnProfile(true);
          return;
        } catch { writeOwnProfile(null); }
      }
      // Every new visitor opens on "Which grants fit your work?" rather than a sample organization's results; the sample is
      // one tap away in the example chips. Inside ETO's frame the sample still opens until ETO sends its own profile.
      if (!embedded || startsBlank(window.location.search)) { setExampleKey("blank"); return; }
      const first = ex.literacy ?? Object.values(ex)[0];
      const f = exampleForm(first);
      setDraft(f); setApplied(f); setVector(first.vector);
    }).catch(() => { setExamples({}); if (!embedded) setExampleKey("blank"); });
  }, []);

  const st = applied.state;
  const stName = STATE_NAMES[st] ?? st;
  const localOnly = Boolean(meta?.programs?.[st]?.local_only);
  // Hand-kept state programs only (no county or city ones) aren't "local".
  const handState = localOnly && (!meta?.programs?.[st]?.local || Boolean(meta?.programs?.[st]?.mixed));
  const HOME_NOUN = nouns(stName, localOnly && !handState);
  // The state tab follows the profile's state: Florida's catalog and county programs, or another state's open calls.
  const progFile = programsFile(meta, st);
  // Until meta.json says, the state tab's place is held, so it doesn't push in among the others later.
  const hasProgs = !meta || Boolean(progFile);
  // A state with no catalog gets a plain line where its tab would be, not an empty tab. With hand-kept county and city
  // programs it has a tab too, and the line says that is all the tab holds.
  const noCatalog = noCatalogNote(meta, st, stName);
  const fl: Loaded<Source<FloridaRec>> = progs[st] ?? { state: "loading" };

  // Ask the gate whenever the search could change. It counts a search once, so refining one costs nothing.
  const blankNow = isBlank(applied);
  useEffect(() => {
    if (blankNow) { setGate({ state: "idle" }); setChecking(false); return; }
    const asked = applied;
    const ctl = new AbortController();
    setChecking(true);
    pickedTab.current = false;
    const timer = window.setTimeout(() => {
      search(applied, vector, ctl.signal, ownProfile)
        .then((g) => { if (!ctl.signal.aborted) { setGate(g); setGateFor(asked); setChecking(false); } })
        .catch(() => { if (!ctl.signal.aborted) { setGate({ state: "error", message: "Search is unavailable right now. Check your connection and try again." }); setGateFor(asked); setChecking(false); } });
    }, 250);
    return () => { ctl.abort(); window.clearTimeout(timer); };
  }, [applied, vector, email, blankNow, recheck]);

  // With links, load (or reuse) the state's files. A new version of a file replaces the old one.
  function want<T>(key: string, link: FileLink | null | undefined, set: (l: Loaded<Source<T>>) => void) {
    if (!link || versions.current[key] === link.version) return;
    versions.current[key] = link.version;
    set({ state: "loading" });
    loadLinked<T>(link).then((d) => set({ state: "ready", data: d })).catch(() => { versions.current[key] = ""; set({ state: "error" }); });
  }
  function loadState(state: string, files: Links) {
    want<FoundationRec>(`fdn-${state}`, files.fdn, (l) => setFdn((m) => ({ ...m, [state]: l })));
    want<FloridaRec>(`fl-${state}`, files.fl, (l) => setProgs((m) => ({ ...m, [state]: l })));
  }
  useEffect(() => {
    if (gate.state !== "full") return;
    want<FederalRec>("fed", gate.files.fed, setFed);
    loadState(st, gate.files);
  }, [gate]);
  const pv = gate.state === "preview" ? gate : null;
  const full = gate.state === "full" ? gate : null;
  const plan = (full ?? pv)?.plan ?? null;
  // The meter (only while the server sends one). A full grant is used by its own button and nothing else.
  const meter = pv?.meter ?? null;
  const [opening, setOpening] = useState(""); // the cluster key being opened
  const [openProblem, setOpenProblem] = useState<{ key: string; text: string } | null>(null);
  // The meter line is said only when its number changes, never on a render or a new search with the same number.
  const saidLeft = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!meter) return;
    if (saidLeft.current !== undefined && saidLeft.current !== meter.left) {
      announce(meter.left ? meterLeft(meter.left, resetDay(meter.resets)) : `${METER_FULL_HEADING}. ${meterFullText(resetDay(meter.resets))}`);
    }
    saidLeft.current = meter.left;
  }, [meter?.left]);
  async function openFull(e: Entry) {
    const key = e.cluster;
    if (!key || opening) return;
    const asked = gate;
    setOpening(key); setOpenProblem(null);
    const r = await openGrant(applied, vector, key);
    setOpening("");
    if (r && "state" in r) { // a plain search came back: show it, with focus on the card if it is still there
      if (r.state === "preview" && Object.values(r.lists).some((l) => l.some((x) => x.key === e.key))) focusTitle(e.key);
      else document.getElementById("results")?.focus();
      setGate((g) => (g === asked ? r : g));
      return;
    }
    if (!r || r.opened === "gone") {
      const text = r ? OPEN_GONE : OPEN_FAILED;
      setOpenProblem({ key, text }); announce(text);
      return; // the button stays, so focus stays
    }
    focusTitle(e.key);
    // A newer search's results are left alone; it carries its own meter.
    setGate((g) => (g !== asked || g.state !== "preview" ? g : {
      ...g, meter: r.meter,
      lists: Object.fromEntries(Object.entries(g.lists).map(([k, list]) => [k, list.map((x) => (x.cluster === key && r.entry ? r.entry : x))])),
    }));
  }
  /** The button is about to go away, so focus moves to the card's title (the same node before and after) rather than
   *  falling to the page. Left alone if the person has moved on. */
  function focusTitle(key: string) {
    const card = document.querySelector(`li[data-k="${key}"]`);
    if (card?.querySelector(".meter-open")?.contains(document.activeElement)) card.querySelector<HTMLElement>(".entry-title > *")?.focus();
  }
  /** The explicit open control on a closed card. With the month used up, only cards that cost nothing keep it. */
  const unlock = (e: Entry) => {
    if (!canOpen(e, meter)) return null;
    const free = e.closed!.free;
    return (
      <div class="meter-open">
        <button type="button" class="btn" {...busyBtn(opening === e.cluster, () => void openFull(e))}>
          {opening === e.cluster ? OPENING_GRANT : free ? showNotCounted(free) : showFull(meter!.left)}
          <span class="sr-only">: {e.title}</span>
        </button>
        {openProblem?.key === e.cluster ? <p class="quiet">{openProblem!.text}</p> : null}
      </div>
    );
  };
  // Once the account shows as paid, it stays so for this sign-in, so a search in flight doesn't stop saving.
  const [paidFor, setPaidFor] = useState<string | null>(null);
  useEffect(() => { if (!email) setPaidFor(null); else if (isPaid(plan)) setPaidFor(email); }, [email, plan]);
  // After checkout, ask again every few seconds (up to about half a minute) until the plan shows as paid.
  useEffect(() => {
    if (!upgraded.current || !email) return;
    if (full) { upgraded.current = false; focusPlan.current = true; setBillNote({ ok: true, text: PLAN_ON }); return; }
    if (recheck >= 10) { upgraded.current = false; focusPlan.current = true; setBillNote({ ok: false, text: PLAN_LATE }); return; }
    const t = window.setTimeout(() => setRecheck((n) => n + 1), 3000);
    return () => window.clearTimeout(t);
  }, [gate, email]);

  // The state and county filters show another state's lists, or part of one, without touching the profile.
  // They come with the other filters, so only with the full results.
  const [place, setPlace] = useState(NO_PLACE);
  useEffect(() => setPlace(NO_PLACE), [st]);
  const vst = full && place.state ? place.state : st; // the state on screen
  const away = vst !== st;
  const county = full ? place.county : "";
  useEffect(() => { if (!county) setNar((m) => (m.fdn.onRecord || m.acc.onRecord ? { ...m, fdn: { ...m.fdn, onRecord: false }, acc: { ...m.acc, onRecord: false } } : m)); }, [county]);
  // A picked state's files come from the gate too, only once it is picked. null: they couldn't be had.
  const [elsewhere, setElsewhere] = useState<Record<string, Links | null>>({});
  useEffect(() => {
    if (!full || !away) return;
    const ctl = new AbortController();
    const got = (files: Links | null) => {
      if (ctl.signal.aborted) return;
      setElsewhere((m) => ({ ...m, [vst]: files }));
      if (files) loadState(vst, files);
    };
    const timer = window.setTimeout(() => {
      needCounties(vst);
      search({ ...applied, state: vst }, vector, ctl.signal)
        .then((g) => got(g.state === "full" ? g.files : null))
        .catch(() => got(null));
    }, PICK_WAIT);
    return () => { ctl.abort(); window.clearTimeout(timer); };
  }, [gate, vst]);

  const [counties, setCounties] = useState<Record<string, Record<string, string[]> | null>>({});
  const [countyShapes, setCountyShapes] = useState<Record<string, CountyShape | null>>({});
  const hasSample = Boolean(pv?.prospects?.sample); // a free account's one full prospect card has its county map too
  useEffect(() => {
    if ((!full && !hasSample) || vst in countyShapes) return;
    setCountyShapes((m) => ({ ...m, [vst]: null }));
    loadCountyMap(vst).then((c) => setCountyShapes((m) => ({ ...m, [vst]: c }))).catch(() => undefined);
  }, [full, hasSample, vst]);
  const countyCountCache = useRef<{ sig: string; out: Map<string, number> } | null>(null);
  /** Counts per county for the map, worked out once per list. */
  function countyCounts(state: string, keys: Set<string>): Map<string, number> {
    const sig = `${state}|${[...keys].join(",")}`;
    if (countyCountCache.current?.sig === sig) return countyCountCache.current.out;
    const src = fdn[state];
    const out = src?.state === "ready" && counties[state] ? countsByCounty(src.data.records, keys, state, counties[state]!) : new Map<string, number>();
    countyCountCache.current = { sig, out };
    return out;
  }
  function needCounties(s: string) {
    if (s in counties) return;
    setCounties((m) => ({ ...m, [s]: null }));
    loadCounties(s).then((c) => setCounties((m) => ({ ...m, [s]: c }))).catch(() => undefined);
  }
  useEffect(() => needCounties(st), [st]);
  const cityList = useMemo(() => expandCities(applied.cities, counties[st] ?? null), [applied.cities, counties, st]);

  // ---------- scoring ----------
  // The same ranking as the background scorer (rank.ts), so ETO's count is the same wherever it is made.
  const profile: Profile = useMemo(() => toProfile(applied, undefined, counties[st] ?? null), [applied, counties, st]);
  // Until the examples load, a first visit is about to show the sample: that is loading, not a blank profile.
  const blank = isBlank(applied) && examples !== null;
  const sim = (vecs: Source<unknown>["vecs"]) => (vector && !blank ? similarities(vecs, vector) : null);

  const fedScored = useMemo(() => fed.state === "ready" && !blank
    ? scoreFederal(fed.data.records, profile, sim(fed.data.vecs)) : null, [fed, profile, vector]);
  const fdnSrc = fdn[st];
  // What's new since the last visit is about the data, not the profile, so it is worked out once per source.
  const fedFresh = useMemo(() => (fed.state === "ready" ? newSince("fed", fed.data.records.map((r) => r.id)) : null), [fed]);
  const fdnFresh = useMemo(() => (fdnSrc?.state === "ready" ? newSince(`fdn-${st}`, fdnSrc.data.records.map((r) => r.ein)) : null), [fdnSrc]);
  const flFresh = useMemo(() => (fl.state === "ready" ? newSince(st === "FL" ? "fl" : `fl-${st}`, fl.data.records.map((r) => r.id)) : null), [fl]);
  const fresh: Record<SourceKey, Fresh | null> = { fed: fedFresh, fdn: fdnFresh, acc: fdnFresh, fl: flFresh };
  // Inside ETO, New means a strong match ETO hasn't seen, shared by everyone who signs in; elsewhere it is this browser's.
  const mark = <T extends Entry>(list: T[] | null, f: Fresh | null) => (etoSeen ? markOrgNew(list, etoSeen) : markNew(list, f));
  const fedAll = useMemo(() => mark(fedScored ? federalEntries(fedScored, profile) : null, fedFresh), [fedScored, fedFresh, etoSeen]);
  // One scoring of the state's foundations, split into the ones accepting applications (src/accepting.ts) and the rest.
  const fdnLists = useMemo(() => (fdnSrc?.state === "ready" && !blank
    ? rankFoundationLists(fdnSrc.data.records, profile, st, cityList, sim(fdnSrc.data.vecs), fdnKinds, fdnPre) : null),
  [fdnSrc, profile, vector, fdnKinds, fdnPre, cityList]);
  const fdnAll = useMemo(() => mark(fdnLists ? fdnLists.fdn : null, fdnFresh), [fdnLists, fdnFresh, etoSeen]);
  const accAll = useMemo(() => mark(fdnLists ? fdnLists.acc : null, fdnFresh), [fdnLists, fdnFresh, etoSeen]);
  const flAll = useMemo(() => mark(fl.state === "ready" && hasProgs && !blank
    ? rankFlorida(fl.data.records, profile, sim(fl.data.vecs), flEar, cityList) : null, flFresh),
  [fl, profile, vector, flEar, st, flFresh, cityList, etoSeen]);
  // Anything marked submitted on the shortlist stops showing in the results and their counts.
  const done = embedded ? NO_KEYS : shortlist.done;
  // Entries marked "Not for us" leave the lists the same way, in this browser only (taste.ts).
  const fedOut = useMemo(() => dropSubmitted(withoutHidden(fedAll, hiddenKeys).entries, done), [fedAll, done, hiddenKeys]);
  const fdnOut = useMemo(() => dropSubmitted(withoutHidden(fdnAll, hiddenKeys).entries, done), [fdnAll, done, hiddenKeys]);
  const accOut = useMemo(() => dropSubmitted(withoutHidden(accAll, hiddenKeys).entries, done), [accAll, done, hiddenKeys]);
  const flOut = useMemo(() => dropSubmitted(withoutHidden(flAll, hiddenKeys).entries, done), [flAll, done, hiddenKeys]);
  // The profile's filters (what you ask for, which funders, timing, the hide list) apply on every tab.
  const fedP = useMemo(() => profileNarrow(fedOut.entries, applied, undefined, pipelineToHide), [fedOut, applied, pipelineToHide]);
  const fdnP = useMemo(() => profileNarrow(fdnOut.entries, applied, undefined, pipelineToHide), [fdnOut, applied, pipelineToHide]);
  const accP = useMemo(() => profileNarrow(accOut.entries, applied, undefined, pipelineToHide), [accOut, applied, pipelineToHide]);
  const flP = useMemo(() => profileNarrow(flOut.entries, applied, undefined, pipelineToHide), [flOut, applied, pipelineToHide]);
  const fedEntries = fedP.entries, fdnEntries = fdnP.entries, accEntries = accP.entries, flEntries = flP.entries;
  // Another state's lists, ranked for the same profile. Kept apart from the profile's own, which feed the headline
  // and ETO's count, and given no New marks.
  const vfdnSrc = fdn[vst];
  const vfl: Loaded<Source<FloridaRec>> = progs[vst] ?? { state: "loading" };
  const awayCities = cityList.length ? AWAY : cityList;
  const awayLists = useMemo(() => (away && vfdnSrc?.state === "ready" && !blank
    ? rankFoundationLists(vfdnSrc.data.records, profile, st, awayCities, sim(vfdnSrc.data.vecs), fdnKinds, fdnPre) : null),
  [away, vfdnSrc, profile, vector, fdnKinds, fdnPre, cityList]);
  const awayOf = (list: Entry[] | undefined) => {
    const out = dropSubmitted(list ? withoutHidden(list, hiddenKeys).entries : null, done);
    return { done: out.hidden, ...profileNarrow(out.entries, applied, undefined, pipelineToHide) };
  };
  const awayFdn = useMemo(() => awayOf(awayLists?.fdn), [awayLists, done, applied, pipelineToHide, hiddenKeys]);
  const awayAcc = useMemo(() => awayOf(awayLists?.acc), [awayLists, done, applied, pipelineToHide, hiddenKeys]);
  const awayFl = useMemo(() => {
    const out = dropSubmitted(away && vfl.state === "ready" && !blank
      ? withoutHidden(rankFlorida(vfl.data.records, profile, sim(vfl.data.vecs), flEar, awayCities), hiddenKeys).entries : null, done);
    return { done: out.hidden, ...profileNarrow(out.entries, applied, undefined, pipelineToHide) };
  }, [away, progs[vst], profile, vector, flEar, cityList, done, applied, pipelineToHide, hiddenKeys]);
  const shownFdn = away ? awayFdn.entries : fdnEntries;
  const shownAcc = away ? awayAcc.entries : accEntries;
  const shownFl = away ? awayFl.entries : flEntries;
  // "More like this": how close each record is to the ones liked, so the lists can be ordered around them. This
  // moves entries up the list and never changes a score, a tier or a count (taste.ts).
  const likeMap = useMemo((): Record<SourceKey, Map<string, number> | null> => {
    const none = { fed: null, fdn: null, acc: null, fl: null };
    if (!taste.state.liked.length) return none;
    const sets = (srcs: Loaded<Source<unknown>>[]): VectorSet[] => srcs.flatMap((x) => (x.state === "ready" ? [x.data.vecs] : []));
    const mean = meanVector(likedRows(taste.state.liked, {
      fed: sets([fed]), fdn: sets(Object.values(fdn)), fl: sets(Object.values(progs)),
    }));
    if (!mean) return none;
    const one = (x: Loaded<Source<unknown>> | undefined) => (x?.state === "ready" ? likeness(x.data.vecs, mean) : null);
    return { fed: one(fed), fdn: one(vfdnSrc), acc: one(vfdnSrc), fl: one(vfl) };
  }, [taste.state.liked, fed, fdn, progs, vfdnSrc, vfl]);
  const tasteActions: TasteActions = {
    liked: useMemo(() => new Set(taste.state.liked), [taste.state.liked]),
    onLike: (e) => { setUndoHide(null); taste.like(e.key); },
    onHide: (e) => {
      taste.hide(e.key);
      setUndoHide({ key: e.key, title: e.title });
      // the card is gone, so keyboard focus goes to the note that says so (and holds Undo)
      window.requestAnimationFrame(() => tasteNoteRef.current?.focus({ preventScroll: true }));
    },
  };
  const hiddenByProfile: Record<SourceKey, number> = { fed: fedP.hidden, fdn: away ? awayFdn.hidden : fdnP.hidden, acc: away ? awayAcc.hidden : accP.hidden, fl: away ? awayFl.hidden : flP.hidden };
  const hiddenDone: Record<SourceKey, number> = { fed: fedOut.hidden, fdn: away ? awayFdn.done : fdnOut.hidden, acc: away ? awayAcc.done : accOut.hidden, fl: away ? awayFl.done : flOut.hidden };
  // Funders to approach (src/prospects.ts): foundations with no open call that likely give to groups like yours.
  const [showProspects, setShowProspects] = useState(true);
  // Ranking a big state takes about a second on a phone, so it runs when the browser is idle, only while the section is on,
  // and the match list never waits for it. A newer profile or city cancels the one in flight.
  const [prospects, setProspects] = useState<ReturnType<typeof rankProspects>>([]);
  const [prospectsBusy, setProspectsBusy] = useState(false);
  useEffect(() => {
    if (!showProspects || vfdnSrc?.state !== "ready" || blank) { setProspects([]); setProspectsBusy(false); return; }
    setProspectsBusy(true);
    const run = () => { setProspects(rankProspects(vfdnSrc.data.records, profile, st, away ? awayCities : cityList, (r) => siteHref(r._site ?? ""), fdnKinds)); setProspectsBusy(false); };
    const idle = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) {
      const id = idle(run, { timeout: 1500 });
      return () => (window as unknown as { cancelIdleCallback: (n: number) => void }).cancelIdleCallback(id);
    }
    const id = setTimeout(run, 50);
    return () => clearTimeout(id);
  }, [vfdnSrc, profile, st, away, cityList, fdnKinds, blank, showProspects]);
  // Recurring local government programs (src/localprograms.ts): the state's CDBG grantees, a tab of their own that no
  // headline count, order, shortlist or ETO count reads.
  const [localRows, setLocalRows] = useState<Funder[] | null>(null);
  const hasLocal = !blank && Boolean(meta?.funders?.states.includes(st));
  useEffect(() => {
    setLocalRows(null);
    if (!hasLocal) return;
    let live = true;
    loadFunders(st).then((r) => { if (live) setLocalRows(r); }).catch(() => { if (live) setLocalRows([]); /* the tab simply doesn't appear */ });
    return () => { live = false; };
  }, [st, hasLocal]);
  const localList = useMemo(() => (localRows ? rankLocalPrograms(localRows, applied, counties[st] ?? null) : null),
    [localRows, applied, counties, st]);
  // Posted by funders (src/posting.ts): approved postings from data/posted.json, open ones for the state, scored by the
  // open-call scorer on words alone (no embedding yet). A tab of its own that no headline count, order or shortlist reads.
  const [postedRows, setPostedRows] = useState<PostedRec[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}data/posted.json`).then((r) => (r.ok ? r.json() : null))
      .then((j: { records?: PostedRec[] } | null) => { if (live && Array.isArray(j?.records)) setPostedRows(j.records); })
      .catch(() => { /* the tab simply doesn't appear */ });
    return () => { live = false; };
  }, []);
  const postedList = useMemo(() => {
    if (!postedRows || blank) return null;
    const open = postedFor(postedRows, st);
    const byId = new Map(open.map((r) => [`posted-${r.id}`, r]));
    const scored = scoreFlorida(open.map(toScorerRec), profile, null, false, cityList).map((x) => ({ rec: byId.get(x.rec.id)!, scored: x }));
    return scored.length ? scored : null;
  }, [postedRows, blank, st, profile, cityList]);
  const vName = STATE_NAMES[vst] ?? vst;
  // Each funder's own county map (funderplaceview.tsx) reads the same county table and outline as the Foundations map.
  const mineCounties = useMemo(() => away ? new Set<string>() : profileCounties(applied.cities, counties[vst]), [away, applied.cities, counties, vst]);
  const placeKit = useMemo(() => ({ stateName: vName, counties: counties[vst], shape: countyShapes[vst], mine: mineCounties }),
    [vName, counties, countyShapes, vst, mineCounties]);
  const fdnByEin = useMemo(() => new Map((vfdnSrc?.state === "ready" ? vfdnSrc.data.records : []).map((r) => [`fdn:${r.ein}`, r])), [vfdnSrc]);
  const placeFor = (e: Entry) => {
    const rec = fdnByEin.get(e.key);
    return full && rec ? <FunderPlaces rec={rec} name={e.title} uid={`m-${e.key.replace(/\W/g, "")}`} state={vst} {...placeKit} /> : null;
  };
  const vLocalOnly = Boolean(meta?.programs?.[vst]?.local_only);
  const NOUN = nouns(vName, vLocalOnly && Boolean(meta?.programs?.[vst]?.local) && !meta?.programs?.[vst]?.mixed);
  // The county filter is worked out from the records, so entries carry nothing extra into the shortlist.
  const towns = county ? counties[vst]?.[county] : undefined;
  const fdnByCounty = useMemo(() => (towns && vfdnSrc?.state === "ready" ? foundationsByCounty(vfdnSrc.data.records, vst, county, towns) : null),
    [towns, vfdnSrc, vst, county]);
  const flByCounty = useMemo(() => (towns && vfl.state === "ready" ? programsOutside(vfl.data.records, county, towns) : undefined),
    [towns, progs[vst], county]);
  // Today's Grants.gov dates for shortlisted federal grants, so a moved or withdrawn deadline shows.
  const listed = useMemo(() => listedNow(shortlist.items, fed.state === "ready"
    ? fed.data.records.map((r) => ({ id: String(r.id), close: closeDate(r.close_date, profile.today ?? new Date()), also: r._also })) : null),
  [shortlist.items, fed, profile.today]);
  const dueSoon = useMemo(() => comingUp(shortlist.items, listed, new Date(), 7), [shortlist.items, listed]);
  const reminders = useMemo(() => reminderItems(shortlist.items, listed, new Date()), [shortlist.items, listed]);

  const lists: Partial<Record<SourceKey, Entry[] | null>> = {};
  if (applied.funder_types.includes("federal")) lists.fed = fedEntries;
  if (applied.funder_types.some((t) => !["federal", "florida"].includes(t))) { lists.fdn = fdnEntries; lists.acc = accEntries; }
  if (hasProgs && applied.funder_types.includes("florida")) lists.fl = flEntries;
  // A preview brings its own counts; with the data here they come from the lists.
  const keys = shownSources(pv ? (Object.keys(pv.counts) as SourceKey[]) : (Object.keys(lists) as SourceKey[]), hasProgs);
  const count = (k: SourceKey, tier: string) => (lists[k] ?? []).filter((e) => e.tier === tier).length;
  const strong = Object.fromEntries(keys.map((k) => [k, pv ? pv.counts[k]!.strong : count(k, "Strong")])) as Record<SourceKey, number>;
  const possible = Object.fromEntries(keys.map((k) => [k, pv ? pv.counts[k]!.possible : count(k, "Possible")])) as Record<SourceKey, number>;
  const missing = (k: SourceKey) => Boolean(full && !full.files[k === "acc" ? "fdn" : k]);
  const ready = Boolean(pv) || (Boolean(full) && !checking && keys.every((k) => lists[k] !== null || missing(k) || ((k === "fdn" || k === "acc") && !meta?.states.includes(st))));

  // A search that failed twice (access.ts tries once more): its message is the answer, and the lists offer to try again.
  const failed = !blank && gate.state === "error";
  // Results came, but by key words only because the model didn't load: the band says why instead of a count.
  const modelDown = !blank && ready && !failed && modelFailed && !vector;
  // Still reading: the band holds the answer's space until the counts arrive, so the page doesn't jump (CLS).
  const waiting = !blank && !ready && (!failed || checking);
  // Pressing Try again and getting results takes the button away, so focus then goes to the results.
  const retried = useRef(false);
  useEffect(() => {
    if (!retried.current || checking || gate.state === "error") return;
    retried.current = false;
    if (document.activeElement === document.body || !document.activeElement?.isConnected) document.getElementById("results")?.focus();
  }, [gate, checking]);
  const searchAgain = () => { retried.current = true; setRecheck((x) => x + 1); };

  // Most strong matches first; keep the order unless another source pulls ahead, so tabs don't shuffle under a reader.
  useEffect(() => {
    if (!ready) return;
    // The foundations accepting applications are not open calls, so their tab goes after the sources that are
    const last = (k: SourceKey) => (k === "acc" ? 1 : 0);
    const ranked = [...keys].sort((a, b) => last(a) - last(b) || strong[b] - strong[a] || possible[b] - possible[a]);
    const same = order.length === keys.length && order.every((k) => keys.includes(k));
    const next = !same || strong[ranked[0]] > strong[order[0]] || ranked.some((k, i) => order[i] !== k && (k === "acc" || order[i] === "acc")) ? ranked : order;
    if (next !== order) setOrder(next);
    // The tab moves only when a new result arrives, never while someone reads this one: to a tab with cards in it.
    if (tabFor.current !== gate) {
      tabFor.current = gate;
      setTab(resultTab(next, keys.filter((k) => (pv ? pv.lists[k]?.length : strong[k] + possible[k])), tab, pickedTab.current));
    }
  }, [ready, gate, JSON.stringify(strong), JSON.stringify(possible), keys.join()]);
  useEffect(() => { if (order.length && (!tab || (!order.includes(tab as SourceKey) && tab !== "shortlist" && tab !== "loc" && tab !== "posted"))) setTab(order[0]); }, [order]);

  const total = keys.reduce((s, k) => s + strong[k], 0);
  // The saved order can still name a source the new state doesn't have (Florida programs after a switch to
  // New York) until the effect above catches up, so keep only today's sources, in that order.
  // Before the first counts, the order the sample usually ends in, so its chips and tabs don't swap places on arrival.
  const usual = ["fdn", "fl", "fed", "acc"];
  const shownOrder = [...order.filter((k) => keys.includes(k)),
    ...keys.filter((k) => !order.includes(k)).sort((a, b) => usual.indexOf(a) - usual.indexOf(b))];
  const parts = shownOrder.map((k) => strong[k] || !possible[k]
    ? n(strong[k], HOME_NOUN[k][2], HOME_NOUN[k][1])
    : `no strong ${HOME_NOUN[k][1]} (${possible[k].toLocaleString("en-US")} ${MORE_WORD})`);
  const listing = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];

  // ---------- profile actions ----------
  const pending = !sameForm(draft, applied);

  const modelProgress = ({ loaded, total }: { loaded: number; total: number }) => {
    if (total) {
      setDl({ loaded, total });
      setBusy(`Getting the matching model ready: ${Math.round(loaded / 1e6)} of ${Math.round(total / 1e6)} MB.${modelHere === false ? ` ${FIRST_TIME}` : ""}`);
    }
  };
  /** The button under "Matched by key words only": loads the matching model for the profile on screen. */
  async function getModel() {
    if (busy) return;
    // A failed load is said once. The band's live heading says it when it newly shows the reason (a search on the full
    // data passes through the ranking line first; a search on a preview gate stays ready and does not, and update()
    // announces nothing either way). A retry from the band leaves that heading as it was, and a failed search keeps
    // its own message there, so those say it here.
    const bandSays = !modelDown && !failed;
    setBusy("Reading your mission");
    let loaded = false;
    try { setVector(await embedMission(queryText(applied), modelProgress)); setModelFailed(false); setModelHere(true); loaded = true; } catch { setModelFailed(true); if (!bandSays) announce(MODEL_FAILED); }
    setBusy(""); setDl(null);
    // The note and its button go away once the model is in, so keyboard focus moves to the results first (a failure keeps the button).
    if (loaded) window.setTimeout(() => { if (document.activeElement === document.body) document.getElementById("results")?.focus(); }, 80);
    // A failure from the lower note puts the reason in the band and drops the note, button and all, so focus goes to the band's retry.
    else if (bandSays) window.setTimeout(() => { if (document.activeElement === document.body) document.getElementById("band-retry")?.focus(); }, 80);
  }

  /** `pressed`: the person pressed Find grants or Update matches, so the results take the screen once they are in. */
  async function update(f: ProfileForm = draft, force = false, pressed = false) {
    if (!force && sameForm(f, applied)) { setStatus("Your matches are already up to date."); return; }
    jump.current = pressed;
    const textChanged = queryText(f) !== queryText(applied);
    let v = vector;
    if (textChanged && (f.mission.trim() || f.keywords.trim())) {
      const ex = Object.values(examples ?? {}).find((e) => e.mission === f.mission && e.keywords === f.keywords);
      if (ex) v = ex.vector;
      else {
        setBusy("Reading your mission");
        try {
          v = await embedMission(queryText(f), modelProgress);
          setModelFailed(false);
          setModelHere(true);
        } catch {
          v = null;
          setModelFailed(true);
        }
      }
    }
    setBusy("");
    setDl(null);
    setVector(v);
    pressedFor.current = f;
    setApplied(f);
    searched.current = true;
    setOwnProfile(true);
    setStatus("updated");
  }

  // ---------- inside ETO ----------
  const onParent = useRef<(m: Incoming) => void>(() => undefined);
  onParent.current = (m) => {
    if (m.type === "eto:profile") {
      fromParent.current = true;
      etoProfile.current = m.profile;
      setLoadedFrom("eto");
      setExampleKey("");
      setDraft(m.profile);
      void update(m.profile, true);
    } else if (m.type === "eto:in-pipeline") {
      setPipeline(new Map(m.items.map((i) => [i.key, i])));
    } else if (m.type === "eto:sent") {
      setSending((s) => { const next = new Set(s); next.delete(m.key); return next; });
      const title = sentTitles.current.get(m.key) ?? "This grant";
      const at = m.stage ? ` at ${m.stage}` : "";
      if (m.ok) {
        setSentNow((s) => new Set(s).add(m.key));
        setPipeline((p) => new Map(p).set(m.key, { key: m.key, stage: m.stage || "Prospect", closed: false }));
        setSentNote({ ok: true, text: m.status === "exists" ? `${title} is already in the funding pipeline${at}.` : `Sent ${title} to the funding pipeline${at}.` });
      } else {
        setSentNote({ ok: false, text: m.message || `${title} wasn't saved. Try again, or add it in Funding.` });
      }
    } else if (m.type === "eto:assertion") {
      // ETO's signed handoff signs this page in. Never outside ETO's page; if it fails, the normal sign-in is still there.
      if (!embedded) return;
      void etoSignIn(m.assertion).then((ok) => {
        if (ok) { setEtoNote(""); setRecheck((n) => n + 1); } // ask the gate again, even when the email didn't change
        // a resent assertion is refused once used, so only speak up when this page really has no sign-in
        else void currentSession().then((s) => { if (!s) setEtoNote("Couldn't sign in with your ETO account. You can still sign in below."); });
      });
    } else if (m.type === "eto:seen") {
      setEtoSeen({ keys: new Set(m.keys), since: m.since });
    } else if (m.type === "eto:profile-saved") {
      setSaving(false);
      if (m.ok && savedDraft.current) etoProfile.current = savedDraft.current;
      setSaveResult(m.ok ? { ok: true, text: "Saved to ETO." } : { ok: false, text: m.message || "The profile wasn't saved. Try again." });
    }
  };
  useEffect(() => {
    if (!parentOrigin) return;
    const stop = listen(parentOrigin, (m) => onParent.current(m));
    post(parentOrigin, { type: "gm:ready", protocol: PROTOCOL });
    return stop;
  }, [parentOrigin]);

  function sendToPipeline(e: Entry) {
    if (!parentOrigin || pipeline.has(e.key) || sending.has(e.key)) return;
    sentTitles.current.set(e.key, e.title);
    setSending((s) => new Set(s).add(e.key));
    setSentNote(null);
    post(parentOrigin, { type: "gm:send", item: payloadFor(e) });
    window.setTimeout(() => {
      if (!sendingRef.current.has(e.key)) return;
      setSending((s) => { const next = new Set(s); next.delete(e.key); return next; });
      setSentNote({ ok: false, text: `ETO didn't answer, so ${e.title} may not have been saved. Check Funding before sending it again.` });
    }, ANSWER_WAIT);
  }

  function saveToParent() {
    if (!parentOrigin) return;
    setSaving(true);
    setSaveResult(null);
    savedDraft.current = draft;
    post(parentOrigin, { type: "gm:save-profile", profile: draft });
    window.setTimeout(() => {
      if (!savingRef.current) return;
      setSaving(false);
      setSaveResult({ ok: false, text: "ETO didn't answer, so the profile may not have been saved. Try again." });
    }, ANSWER_WAIT);
  }

  const pipelineKeys = useMemo(() => new Set(pipeline.keys()), [pipeline]);
  const markAction: MarkAction = {
    label: (e, on) => (on ? `In pipeline: ${pipeline.get(e.key)?.stage || "Prospect"}` : "Send to funding pipeline"),
    busy: sending,
  };
  const orderNote = searchWords(q).length ? "Best matches for your words come first."
    : taste.state.liked.length ? `Ordered around the ${taste.state.liked.length.toLocaleString("en-US")} you liked. Scores are unchanged.` : undefined;
  const markProps = {
    ...(embedded
      ? { marked: pipelineKeys, onMark: sendToPipeline, action: markAction }
      : { marked: shortlist.keys, onMark: shortlist.toggle }),
    taste: tasteActions, orderNote,
  };

  // The answer to pressing the button, said where it was pressed, once the new scores exist.
  // Said once the results for the profile just searched are in (on every path: preview, full and ETO's), then kept.
  const updated = updatedLine(status, ready, gateFor, applied, pressedFor.current, total, modelDown);
  const statusText = status === "updated" ? updated ?? "" : status;
  useEffect(() => {
    if (!updated) return;
    setStatus(updated);
    if (!jump.current) return;
    // A pressed search: fold the phone's profile away and hand the screen to the results, where focus also goes
    // (the Find grants form is gone, and on a phone Update matches is hidden with the profile).
    jump.current = false;
    setPhoneOpen(false); // only phones fold the profile; elsewhere this changes nothing
    window.requestAnimationFrame(() => {
      document.getElementById("results")?.focus({ preventScroll: true });
      // With the model down the band holds the reason and its button, so it stays in view instead of the tabs.
      if (modelDown) window.scrollTo({ top: 0 });
      else showTabs();
    });
  }, [updated]);
  // Inside ETO: once the matches for ETO's own saved profile are ready, tell ETO which are strong. ETO counts the
  // new ones for its sidebar and remembers them as seen. Matches for an unsaved edit are never sent.
  useEffect(() => {
    if (!parentOrigin || !etoSeen || !ready || busy || modelFailed || !vector) return;
    if (!etoProfile.current || !sameForm(applied, etoProfile.current)) return;
    const keys = strongKeys([fedAll, fdnAll, accAll, flAll]);
    const sig = `${st}|${keys.join(",")}`;
    if (sig === countedRef.current) return;
    countedRef.current = sig;
    post(parentOrigin, { type: "gm:matches", keys, counted_at: new Date().toISOString() });
  }, [parentOrigin, etoSeen, ready, busy, modelFailed, vector, applied, fedAll, fdnAll, accAll, flAll, st]);

  function chooseExample(key: string) {
    const ex = examples?.[key];
    const f = ex ? exampleForm(ex) : { ...BLANK, state: draft.state };
    setExampleKey(key);
    setOwnProfile(false);
    setDraft(f);
    // An example applies at once, and has its vector ready, so nothing needs downloading.
    setApplied(f);
    setVector(ex ? ex.vector : null);
    setStatus("");
    // Cleared: the band now asks for the mission, so the cursor goes there.
    if (!ex) window.requestAnimationFrame(() => promptRef.current?.focus());
  }

  /** The first-run prompt in the band: the mission and the state, then the same update as the form's button. */
  function findGrants(ev: Event) {
    if (busy) { ev.preventDefault(); return; }
    ev.preventDefault();
    if (!draft.mission.trim()) { promptRef.current?.focus(); setStatus("Describe your work first, in a sentence or two."); return; }
    void update(draft, false, true);
  }

  // The profile saved to a Pro account, put on screen once per visit unless the person already searched.
  function loadFromAccount(f: ProfileForm, v: number[] | null): boolean {
    if (searched.current || fromAccount.current || embedded || fromParent.current) return false;
    fromAccount.current = true;
    // Already on screen from this browser's copy: keep it, so the matches aren't ranked again.
    if (sameForm(f, appliedRef.current)) { setOwnProfile(true); if (v && !vectorRef.current) setVector(v); return true; }
    setLoadedFrom("account");
    setExampleKey("");
    setDraft(f);
    // update() marks the profile as the person's own once it is on screen, so nothing older is saved over it.
    if (v || !(f.mission.trim() || f.keywords.trim())) { setApplied(f); setVector(v); setOwnProfile(true); setStatus("Loaded the profile saved to your account."); }
    else void update(f, true); // saved without a vector: read the mission here
    return true;
  }
  // Consultant: another client's profile (or a blank one for a new client) replaces the one on screen.
  function showClientProfile(f: ProfileForm | null, v: number[] | null) {
    fromAccount.current = true;
    setLoadedFrom("account");
    setExampleKey("");
    if (!f) {
      const b = { ...BLANK, state: applied.state };
      writeOwnProfile(null); // this client has no profile yet, so the next visit doesn't open another client's
      setDraft(b); setApplied(b); setVector(null); setOwnProfile(false);
      setStatus("New client. Describe their work, then press Update matches.");
      return;
    }
    setDraft(f);
    if (v || !(f.mission.trim() || f.keywords.trim())) { setApplied(f); setVector(v); setOwnProfile(true); setStatus(""); }
    else void update(f, true);
  }
  const sync = useAccountSync({
    email, enabled: !embedded && !!email, items: shortlist.items, replace: shortlist.replace,
    applied, vector, ownProfile, loadProfile: loadFromAccount, showProfile: showClientProfile,
  });
  const consultant = Boolean(sync.ws?.paid && sync.ws.on && sync.ws.plan === "consultant");
  // Consultant: every client's open deadlines, the open one from the page and the rest from the account.
  async function allClientReminders(): Promise<{ id: string; items: ReturnType<typeof reminderItems> }[]> {
    const out = [];
    for (const c of sync.ws?.clients ?? []) {
      if (c.id === sync.ws?.id) { out.push({ id: c.id, items: reminders }); continue; }
      const w = parseWorkspace(await myWorkspace(c.id));
      out.push({ id: c.id, items: reminderItems(w.shortlist ?? [], listed, new Date()) });
    }
    return out;
  }
  const synced = Boolean(sync.ws?.on);
  appliedRef.current = applied;
  vectorRef.current = vector;
  // Keep the account's own profile in this browser while saving is on; forget it when saving stops or on sign-out.
  useEffect(() => {
    if (sync.ws && !sync.ws.on) writeOwnProfile(null);
    else if (synced && ownProfile && !isBlank(applied)) writeOwnProfile(applied, vector);
  }, [synced, sync.ws?.on, ownProfile, applied, vector]);
  const hadEmail = useRef<string | null>(null);
  useEffect(() => { if (hadEmail.current && !email && sessionKnown) writeOwnProfile(null); hadEmail.current = email; }, [email, sessionKnown]);

  function loadProfile(f: ProfileForm) {
    setLoadedFrom("file");
    setExampleKey("");
    setDraft(f);
    setStatus("Loaded your profile. Press Update matches to see your matches.");
  }

  const isExample = exampleKey && exampleKey !== "blank" && examples?.[exampleKey]
    && sameForm({ ...applied }, { ...exampleForm(examples[exampleKey]), ...pickRest(applied) });

  // The state is known once the visitor picked one, or once a profile with its own state is on screen (an example, a
  // saved or loaded profile, ETO's). Only a blank profile that nobody chose a state for asks "Choose your state".
  const stateKnown = statePicked || exampleKey !== "blank";
  const formProps = {
    draft, setDraft, stateKnown, onStatePick: () => setStatePicked(true), examples: examples ?? {}, exampleKey, loadedLabel: loadedLabel(loadedFrom), onExample: chooseExample, onLoad: loadProfile, onUpdate: () => void update(draft, false, true),
    pending, busy, status: statusText, applied,
    parent: embedded ? { onSave: saveToParent, saving, result: saveResult } : undefined,
  };

  // ---------- the band ----------
  // The first-run band lists the few marked "chip"; the menu in the full form has every example.
  const { chips: chipExamples, more: moreExamples, moreLabel } = exampleChips(examples ?? {});
  // Only once the examples have loaded: until then a first visit is about to show the sample, not a blank profile.
  const firstRun = blank && !showForm && !embedded && examples !== null && !fromParent.current;
  const fdnRecs = fdnSrc?.state === "ready" ? fdnSrc.data.records.length : 0;
  const rankingLine = `Reading ${fdnRecs ? `${fdnRecs.toLocaleString("en-US")} ` : ""}${stName} foundations' tax returns against your mission.`;
  const answerFor = isExample ? `for the ${examples![exampleKey].label.toLowerCase()} sample in ${stName}` : `for your profile in ${stName}`;
  function openTab(k: string) {
    pickTab(k);
    window.requestAnimationFrame(() => {
      tabRefs.current[k]?.focus({ preventScroll: true });
      showTabs();
    });
  }
  /** Brings the result tabs to the top of the screen; it glides only when motion is on (main.tsx, reducedMotion). */
  function showTabs() {
    tabsRef.current?.scrollIntoView({ block: "start", behavior: document.documentElement.classList.contains("motion") ? "smooth" : "auto" });
  }

  // ---------- render ----------
  // A picked state with programs gets their tab even when the profile's own state has none. Once open, the tab stays
  // while states are picked on it: taking it away would drop the focused State select.
  const addFl = Boolean(full) && !keys.includes("fl") && applied.funder_types.includes("florida")
    && (tab === "fl" || (away && Boolean(programsFile(meta, vst))));
  const tabKeys: SourceKey[] = addFl ? [...shownOrder, "fl"] : shownOrder;
  const awayList = (k: SourceKey) => (k === "fdn" ? shownFdn : k === "acc" ? shownAcc : shownFl);
  const viewCount = (k: SourceKey, tier: "Strong" | "Possible") => (away && k !== "fed"
    ? (awayList(k) ?? []).filter((e) => e.tier === tier).length : tier === "Strong" ? strong[k] : possible[k]);
  const counted = (k: SourceKey) => (away && k !== "fed" ? Boolean(awayList(k)) : Boolean(pv || lists[k]));
  // The local tab goes away with its list (a new state, a blank profile, another state's view): leave it then. While the
  // list is still being read its tab is held, and a person who picks it stays on it.
  const localHeld = localTabHeld(hasLocal, localRows, away);
  useEffect(() => { if (!localHeld && localTabGone(tab, away, Boolean(localList?.length))) setTab(order[0] ?? ""); }, [tab, away, localHeld, Boolean(localList?.length)]);
  useEffect(() => { if (order.length && tab === "posted" && (away || !postedList)) setTab(order[0]); }, [tab, away, Boolean(postedList)]);
  useEffect(() => { if (tab && tab !== "shortlist" && tab !== "loc" && tab !== "posted" && order.length && !tabKeys.includes(tab as SourceKey)) setTab(order[0]); }, [tabKeys.join()]);
  // Each tab: its name, strong and possible together, and strong alone (the main number on the tab).
  const allTabs: [string, string, number | null, number | null][] = [
    ...tabKeys.map((k): [string, string, number | null, number | null] => [k, NOUN[k][0],
      counted(k) ? viewCount(k, "Strong") + viewCount(k, "Possible") : null, counted(k) ? viewCount(k, "Strong") : null]),
    // After the open-call tabs, counted on its own: these are recurring programs, not calls.
    ...(localList?.length && !away ? [["loc", LOCAL_TITLE, countTier(localList, "Strong") + countTier(localList, "Possible"), countTier(localList, "Strong")] as [string, string, number | null, number | null]]
      // its place is held while the list is read
      : localHeld ? [["loc", LOCAL_TITLE, null, null] as [string, string, number | null, number | null]] : []),
    ...(postedList && !away ? [["posted", POSTED_TITLE, postedList.filter((x) => x.scored.tier !== "Long shot").length, postedList.filter((x) => x.scored.tier === "Strong").length] as [string, string, number | null, number | null]] : []),
    ...(embedded ? [] : [["shortlist", "Shortlist", shortlist.items.length, null] as [string, string, number | null, number | null]]),
  ];
  // A tab that reads "0 +0" has nothing to open, so it isn't drawn (tabs.ts says which stay).
  const tabs = hideEmptyTabs(allTabs);
  // While the lists load no tab has been picked yet (the one with the most strong matches will be), so the first one
  // shows loading rows rather than a list that would be swapped out a moment later. A tab that was hidden gives way to the first.
  const onTab = tab && tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0] || "";
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  // The Local tab can be taken away while a person is on it (its list failed): focus then goes to the selected tab.
  const locShown = tabs.some(([k]) => k === "loc");
  const hadLoc = useRef(false);
  const refocus = useRef<string | null>(null);
  // Read while rendering: the page still has the tab here, and once it is gone nobody can say where focus was.
  if (hadLoc.current && !locShown) {
    const el = document.activeElement;
    const on = el?.id === "tab-loc" ? "tab" : el?.closest("#panel-loc") ? "panel" : !el || el === document.body ? "page" : "elsewhere";
    if (localTakesFocus(tab === "loc", on)) refocus.current = "";
  }
  hadLoc.current = locShown;
  useEffect(() => {
    if (refocus.current === null) return;
    const el = document.activeElement;
    const next = localRefocus(refocus.current, !el || el === document.body, el?.id ?? "", tab, onTab);
    refocus.current = next.left;
    if (next.focus) tabRefs.current[next.focus]?.focus();
  }, [tab, onTab, locShown]);
  const tabsRef = useRef<HTMLDivElement>(null);
  // An underline slides to the newly selected tab (transform only; at once with reduced motion). The tab's own cloth
  // fill changes at once, so its label is never white on paper mid-slide.
  useLayoutEffect(() => {
    const box = tabsRef.current, el = tabRefs.current[onTab];
    const ink = box?.querySelector(".tab-ink") as HTMLElement | null;
    if (!box || !ink) return;
    const place = () => {
      const t = tabRefs.current[onTab];
      if (!t) { ink.style.opacity = "0"; return; }
      ink.style.opacity = "1";
      ink.style.width = `${t.offsetWidth}px`;
      ink.style.transform = `translate(${t.offsetLeft}px, ${t.offsetTop + t.offsetHeight - ink.offsetHeight}px)`;
    };
    place();
    if (!el) return;
    const ro = new ResizeObserver(place);
    ro.observe(box);
    return () => ro.disconnect();
  });
  function onTabKey(ev: KeyboardEvent, i: number) {
    const dir = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
    const to = ev.key === "Home" ? 0 : ev.key === "End" ? tabs.length - 1 : dir ? (i + dir + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    ev.preventDefault();
    pickTab(tabs[to][0]);
    tabRefs.current[tabs[to][0]]?.focus();
  }

  // The masthead's links: in the SBR top bar on the site, in the plain masthead inside ETO's frame.
  const mastLinks = (
    <>
      {embedded ? null : <a class="band-btn plans-link" href="#/plans">Plans</a>}
      {embedded ? null : (
        <a class="short-count" href="#results" onClick={() => pickTab("shortlist")}>
          <IconMark on={shortlist.items.length > 0} /><span class="short-word">Shortlist</span> <span class="num">{shortlist.items.length}</span>
        </a>
      )}
      {email ? (
        <AccountPanel email={email} embedded={embedded} paid={isPaid(plan) || paidFor === email} billBusy={billBusy}
          onManage={() => void managePlan()} onUpgrade={() => upgrade("pro", "month", "header")}
          onDeleted={() => setGoneNote(true)}
          plan={<PlanNote email={email} paid={paidFor === email} note={null} headingId="account-plan-h" />}>
          {embedded ? null : (
            <>
              <SyncNote ws={sync.ws} turn={sync.turn} state={sync.state} />
              <WeeklyEmail email={email} form={applied} vector={vector} reminders={reminders} paid={paidFor === email}
                clients={consultant && sync.ws?.id ? { client: { id: sync.ws.id, label: sync.ws.clients.find((c) => c.id === sync.ws!.id)?.label ?? "This client" }, allReminders: allClientReminders } : null} />
              {paidFor === email ? null : <p class="note">{PRO_EMAIL_LINE}</p>}
            </>
          )}
        </AccountPanel>
      ) : (
        <button type="button" class="band-btn sign-in" onClick={() => setSignInOpen(true)}><IconUser /><span class="sign-word">Sign in</span></button>
      )}
      {embedded ? null : <ThemeToggle />}
    </>
  );

  return (
    <>
      <a class="skip-link" href="#results">Skip to results</a>
      <header class={`band${firstRun ? " first-run" : ""}`}>
        {embedded ? null : <TopBar>{mastLinks}</TopBar>}
        <div class="band-inner">
          {embedded ? (
            <div class="masthead">
              <p class="name">Grant Matcher</p>
              <div class="mast-links">{mastLinks}</div>
            </div>
          ) : null}
          {firstRun ? (
            <form class="ask" onSubmit={findGrants} aria-labelledby="ask-h">
              <h1 id="ask-h" class="answer">Which grants fit your work?</h1>
              <p class="ask-lede">{ASK_LEDE}</p>
              <label for="ask-mission" class="ask-label">What does your organization do, and where?</label>
              <p class="ask-hint" id="ask-mission-hint">{MISSION_HINT}</p>
              <textarea id="ask-mission" ref={promptRef} rows={3} value={draft.mission} aria-describedby="ask-mission-hint"
                        placeholder="For example: we run an after-school reading program for elementary students."
                        onInput={(e) => setDraft((d) => ({ ...d, mission: (e.target as HTMLTextAreaElement).value }))} />
              <div class="ask-row">
                <label class="ask-state">State
                  <select required value={stateKnown ? draft.state : ""}
                          onChange={(e) => { setStatePicked(true); setDraft((d) => ({ ...d, state: (e.target as HTMLSelectElement).value })); }}>
                    <option value="" disabled>Choose your state</option>
                    {STATES.map((c) => <option value={c} key={c}>{STATE_NAMES[c]}</option>)}
                  </select>
                </label>
                <button type="submit" class="btn ask-go" {...busyBtn(Boolean(busy))}>{busy ? "Finding grants" : "Find grants"}</button>
              </div>
              {modelHere === false && !busy ? <p class="ask-note">{FIRST_DOWNLOAD}</p> : null}
              {dl ? <ModelProgress dl={dl} first={modelHere === false} /> : busy ? <p class="ask-note" role="status">{busy}.</p> : statusText ? <p class="ask-note" role="status">{statusText}</p> : null}
              {examples && Object.keys(examples).length ? (
                <div class="ask-examples">
                  <span id="ask-ex">Or try an example:</span>
                  <ul aria-labelledby="ask-ex">
                    {chipExamples.map(([k, v]) => (
                      <li key={k}><button type="button" class="chip on-cloth" onClick={() => chooseExample(k)}>{v.label}</button></li>
                    ))}
                    {/* The rest are in the full form's menu, grouped by cause. */}
                    {moreExamples ? <li><button type="button" class="chip on-cloth" onClick={() => { setShowForm(true); setFocusExamples(true); }}>{moreLabel}</button></li> : null}
                  </ul>
                </div>
              ) : null}
              <p class="ask-note">Your profile goes to our search server to rank grants and isn't saved there. <button type="button" class="band-btn" onClick={() => setShowForm(true)}>Use the full profile form</button></p>
            </form>
          ) : (
            <>
              <div class={`answer-block${waiting ? " waiting" : (failed && !checking) || modelDown ? " failed" : ""}`}>
                <h1 class="answer" aria-live="polite">
                  {blank ? "Describe your work to see which grants fit."
                    : gate.state === "error" && !checking ? gate.message
                    : !ready ? <><span class="answer-hold" aria-hidden="true"><span class="answer-n">00</span> <span class="answer-word">strong matches</span></span><span class="answer-wait">{rankingLine}</span></>
                    : modelDown ? `${NO_MODEL} ${MODEL_FAILED}`
                    : total ? <><AnswerCount n={total} /> <span class="answer-word">{total === 1 ? "strong match" : "strong matches"}</span></>
                    : <span class="answer-word">No strong matches yet</span>}
                </h1>
                {modelDown ? <button type="button" id="band-retry" class="btn" {...busyBtn(Boolean(busy), () => void getModel())}>{GET_MODEL}</button> : null}
                {waiting || (!blank && ready && !failed) ? <p class="answer-for">{answerFor}</p> : null}
              </div>
              {dl ? <ModelProgress dl={dl} first={modelHere === false} /> : null}
              {(waiting || (!blank && ready && !failed)) && shownOrder.length ? (
                <ul class={`src-chips${waiting ? " hold" : ""}`} aria-label="Matches by source">
                  {shownOrder.map((k) => (
                    <li key={k}>
                      <button type="button" class="src-chip" aria-controls={`panel-${k}`} onClick={() => openTab(k)}>
                        <span class="src-name"><span class="tab-long">{HOME_NOUN[k][0]}</span><span class="tab-short" aria-hidden="true">{shortName(k, stName)}</span></span>
                        <span class="src-n"><span class="fig">{waiting ? "00" : strong[k].toLocaleString("en-US")}</span> strong</span>
                        <span class="src-p"><span class="sep" aria-hidden="true">·</span><span class="sr-only">,</span> <span class="fig">{waiting ? "000" : possible[k].toLocaleString("en-US")}</span> {MORE_WORD}</span>
                        <IconChevron />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p class="lede">
                <span class="lede-long">{meta ? heroLine(coverageFacts(meta, st)) : "Federal grants and foundations."} Ranked against your mission, with the reasons spelled out.</span>
                <span class="lede-short">{PHONE_LEDE}</span>
              </p>
            </>
          )}
        </div>
      </header>

      <div class={`layout${firstRun ? " first-run" : ""}`}>
        {firstRun ? null : (
          <aside class="side" aria-label="Your organization">
            <div id="profile-panel" ref={panelRef} class={`profile-panel${phoneOpen || blank ? " open" : ""}${examples === null ? " starting" : ""}`}>
              {consultant ? (
                <ClientBar clients={sync.ws!.clients.length ? sync.ws!.clients : [{ id: "", label: "My organization" }]} current={sync.ws!.id}
                           onSwitch={sync.switchTo} onAdd={sync.add} onRename={sync.rename} onDelete={sync.remove} />
              ) : null}
              <ProfileFormView idp="p" {...formProps} />
            </div>
          </aside>
        )}

        <main id="results" tabIndex={-1} class="main">
          {embedded ? (
            <div class="toast-wrap" role="status">
              {sentNote?.ok ? <p class="toast">{sentNote.text}</p> : null}
            </div>
          ) : null}
          {embedded && sentNote && !sentNote.ok ? <p class="toast warn" role="alert">{sentNote.text}</p> : null}
          {embedded && etoNote ? <p class="note warn-note" role="status">{etoNote}</p> : null}
          {payStep ? (
            <section class="note pay-step" aria-labelledby="pay-step-h">
              <h2 class="weekly-h" id="pay-step-h" tabIndex={-1} ref={payHeading}>{PAY_HEADING}</h2>
              <p>{PAY_LEAD}</p>
              <ul class="pay-lines">{payLines(payStep.plan, payStep.interval).map((l) => <li key={l}>{l}</li>)}</ul>
              <div class="lock-actions">
                <button type="button" class="btn primary" {...busyBtn(billBusy, () => void goToPayment())}>{billBusy ? OPENING : GO_TO_PAYMENT}</button>
                <button type="button" class="link-btn" {...busyBtn(billBusy, notNow)}>{NOT_NOW}</button>
              </div>
              <LegalLinks newTab plans={false} />
            </section>
          ) : null}
          {billNote && !(email && !embedded) && (billNote.text !== CANCELLED || sessionKnown) ? <p class={`note${billNote.ok ? "" : " warn-note"}`} tabIndex={-1} ref={loneNote}>{shownNote!.text}</p> : null}
          {signInProblem ? <p class="note warn-note" role="alert">{signInProblem}</p> : null}
          {emailOffLink ? <EmailOff kind={emailOffLink.kind} token={emailOffLink.token} /> : null}
          {!embedded && email ? <MeterNotice email={email} start={pv?.reason === "free" ? pv.notice : undefined} saved={pv?.noticeHidden} /> : null}
          {goneNote && !email ? <p class="note" tabIndex={-1} ref={goneRef}>{ACCOUNT_DELETED}</p> : null}
          {/* The plan, saving and email live in the Account panel; "Your plan" also shows here with a billing message. */}
          {!embedded && email && billNote ? <PlanNote email={email} paid={paidFor === email} note={billNote} headingRef={planHeading} /> : null}
          {!embedded && dueSoon.length && tab !== "shortlist" ? (
            <p class="note due-soon">
              <strong>{dueSoon.length === 1 ? "1 grant on your shortlist is" : `${dueSoon.length} grants on your shortlist are`} due within a week</strong>
              {dueSoon[0].days < 0 ? ", and one is past due" : ""}.{" "}
              <button type="button" class="link-btn" onClick={() => pickTab("shortlist")}>Open your shortlist</button>
            </p>
          ) : null}
          {(isExample || examples === null) && !failed ? (
            // While the examples load, the note's place is held unseen so the tabs don't drop when it arrives.
            // The button does what the form's "Clear the sample" does: the band then asks for the person's own work.
            <div class={`note sample-results${isExample ? "" : " hold"}`}>
              <p><strong>Example results</strong> for a sample organization,{" "}
                <i>{isExample ? examples![exampleKey].label : "Youth reading program"}</i>.</p>
              <button type="button" class="btn" onClick={() => chooseExample("blank")}>Search with your own work</button>
            </div>
          ) : null}
          {!blank && ready && !vector && !modelDown ? (
            <section class={`note no-model${modelFailed ? " warn-note" : ""}`} aria-labelledby="no-model-h">
              <p id="no-model-h"><strong>{NO_MODEL}</strong>{modelFailed ? ` ${MODEL_FAILED}` : ""}</p>
              <button type="button" class="btn" {...busyBtn(Boolean(busy), () => void getModel())}>{GET_MODEL}</button>
            </section>
          ) : null}

          {blank ? <BlankSteps firstRun={firstRun} plans={!(isPaid(plan) || (email !== null && paidFor === email))} onUpgrade={() => upgrade("pro", "month", "first-run")} /> : (
            <>
              {noCatalog ? <p class="note" id="no-catalog">{noCatalog}</p> : null}
              <div class="tabs" role="tablist" aria-label="Results by source" ref={tabsRef}>
                <span class="tab-ink" aria-hidden="true" />
                {tabs.map(([k, label, c, sc], i) => (
                  <button type="button" role="tab" key={k} id={`tab-${k}`}
                          aria-label={tabName([k, label, c, sc])}
                          aria-selected={onTab === k} aria-controls={`panel-${k}`}
                          tabIndex={onTab === k ? 0 : -1} ref={(el) => { tabRefs.current[k] = el; }}
                          onClick={() => pickTab(k)} onKeyDown={(ev) => onTabKey(ev as KeyboardEvent, i)}>
                    {/* The counts are drawn from data-n by CSS, not as text: the name above already says them, and a count in the button's text would have to be in the name word for word. */}
                    <span class="tab-label"><span class="tab-long">{label}</span><span class="tab-short" aria-hidden="true">{shortName(k, vName)}</span></span>
                    {c === null ? null : k === "shortlist" ? <span class="tab-count" aria-hidden="true" data-n={c.toLocaleString("en-US")} />
                      : <span class="tab-count" aria-hidden="true"><span class="tab-strong" data-n={(sc ?? 0).toLocaleString("en-US")} /><span class="tab-poss" data-n={(c - (sc ?? 0)).toLocaleString("en-US")} /></span>}
                  </button>
                ))}
              </div>
              {tabs.map(([k]) => (
                <section role="tabpanel" id={`panel-${k}`} aria-labelledby={`tab-${k}`} hidden={onTab !== k} key={k} class="panel">
                  {onTab !== k ? null : failed && k !== "shortlist" && k !== "loc" && k !== "posted" ? <SearchFailed message={gate.state === "error" ? gate.message : ""} busy={checking} onRetry={searchAgain} />
                    : tab || failed ? panel(k) : <Skeleton label={k === "fed" ? "Opening the federal grant list." : k === "fdn" || k === "acc" ? `Opening the ${vName} foundation file.` : k === "fl" ? `Opening the ${vName} program list.` : k === "loc" ? "Opening the local government list." : "Opening your shortlist."} />}
                </section>
              ))}
            </>
          )}
          {/* Funders to ask, below the results and outside every tab: they are not grants and are never ranked. */}
          {!blank && ready && meta?.funders?.states.includes(st) ? (
            <Funders key={st} state={st} stateName={stName} cities={applied.cities} counties={counties[st] ?? null} info={meta.funders} />
          ) : null}
          {blank || !ready ? null : (
            <details class="ready">
              <summary><h2>Getting ready to apply</h2></summary>
              <Checklist state={st} local={Boolean(meta?.programs?.[st]?.local)} floridaHeld={Boolean(meta?.florida_held)} />
            </details>
          )}
          <Footer meta={meta} state={stateKnown ? st : ""} />
        </main>
      </div>
      {!firstRun && !embedded ? (
        <div class="phone-dock">
          <button type="button" class="btn" aria-expanded={phoneOpen} aria-controls="profile-panel" onClick={editProfile}>
            {phoneOpen ? "Close profile" : "Edit profile"}
          </button>
          {!blank && !pv && !failed && tab && tab !== "shortlist" && tab !== "loc" && tab !== "posted" ? (
            <button type="button" class="btn" onClick={openFilters}>
              Filters{filtersOn(tab as SourceKey) ? ` (${filtersOn(tab as SourceKey)} on)` : ""}
            </button>
          ) : null}
        </div>
      ) : null}
      <SignIn open={signInOpen} onClose={() => setSignInOpen(false)} embedded={embedded} picked={pendingUpgrade.current} />
    </>
  );


  function editProfile() {
    const open = !phoneOpen;
    setPhoneOpen(open);
    if (open) window.requestAnimationFrame(() => {
      const panel = document.getElementById("profile-panel");
      panel?.scrollIntoView({ block: "start" });
      (panel?.querySelector("select, textarea, input") as HTMLElement | null)?.focus({ preventScroll: true });
    });
  }
  function openFilters() {
    setFiltersOpen(true);
    window.requestAnimationFrame(() => {
      const bar = document.querySelector(`#panel-${tab} .narrow`) as HTMLElement | null;
      bar?.scrollIntoView({ block: "start" });
      (bar?.querySelector("input[type=search]") as HTMLElement | null)?.focus({ preventScroll: true });
    });
  }
  /** How many filters are on for a tab, for the Filters buttons. */
  function filtersOn(k: SourceKey): number {
    const n = nar[k];
    if (!n) return 0;
    return Object.entries(n).filter(([key, v]) => key !== "q" && Boolean(v)).length + (away && k !== "fed" ? 1 : 0) + (county && k !== "fed" ? 1 : 0) + (q.trim() ? 1 : 0);
  }

  function panel(k: string) {
    const body = scoredPanel(k);
    return k === "fl" && meta?.nc?.[vst] ? <>{body}<NcStubs state={vst} stateName={vName} /></> : body;
  }

  function scoredPanel(k: string) {
    if (k === "shortlist") return <ShortlistPanel list={shortlist} listed={listed} synced={synced} />;
    if (k === "posted") return postedList ? <PostedView list={postedList} /> : null;
    if (k === "loc") return localList && meta?.funders ? <LocalProgramsView list={localList} info={meta.funders} state={st} stateName={stName} /> : loading("Opening the local government list.");
    if (pv) return previewPanel(k as SourceKey);
    const unavailable = "This data isn't available right now. Try again in a few minutes.";
    if (k === "fed" && missing(k)) return <p class="note">{unavailable}</p>;
    if (k !== "fed" && full) {
      const source = k as SourceKey;
      const files = away ? elsewhere[vst] : full.files;
      if (files === null) return awayNote(source, `${vName} data couldn't be loaded. Try again in a few minutes.`);
      if (files && !files[source === "acc" ? "fdn" : source]) {
        return awayNote(source, (source === "fl" && noCatalogNote(meta, vst, vName))
          || (away ? `${vName} ${NOUN[source][1]} aren't available yet.` : unavailable));
      }
    }
    if (k === "fed") return federalPanel();
    if (k === "fdn") return foundationPanel();
    if (k === "acc") return acceptingPanel();
    return floridaPanel();
  }

  /** The count line for one source. With filters on it counts what they leave, so it agrees with the list below. */
  function tally(k: SourceKey, caption: preact.ComponentChildren, shown?: Entry[]) {
    const on = Boolean(shown) && isNarrowed(cur(k));
    const s = on ? shown!.filter((e) => e.tier === "Strong").length : viewCount(k, "Strong");
    const p = on ? shown!.filter((e) => e.tier === "Possible").length : viewCount(k, "Possible");
    return (
      <div class="tally">
        <h2>{s ? <strong>{s.toLocaleString("en-US")}</strong> : "0"} {STRONG_WORD} {NOUN[k][1]},{" "}
          <strong>{p.toLocaleString("en-US")}</strong> {MORE_WORD}{on ? " with your filters" : ""}</h2>
        <p class="quiet">{caption}</p>
        <div class="key">
          <span class="key-scale" aria-hidden="true" title="The score rule: marks at 60 (strong) and 35 (possible)">
            <span class="ledger-rule"><span class="tick t35" /><span class="tick t60" /></span>
            <span class="key-labels"><span class="l60">60 strong</span><span class="l35">35 possible</span></span>
          </span>
          <span><strong>How to read the score:</strong> the figure in each entry's margin is its score out of 100, with the rule beside it. Strong is 60 or more; possible is 35 to 59.</span>
        </div>
      </div>
    );
  }

  function cur(k: SourceKey): Narrow {
    const not = k === "fl" ? flByCounty : (k === "fdn" || k === "acc") && fdnByCounty
      ? new Set([...fdnByCounty.outside, ...(nar[k].onRecord ? fdnByCounty.unrecorded : [])]) : undefined;
    return { ...nar[k], q, not };
  }

  function pickState(state: string) {
    setPlace({ state, county: "" });
    // Choices about the last state's list. Another state's list has no New marks or "your cities", so a box left
    // checked would disappear while still filtering.
    setNar((m) => ({ ...m, fl: { ...m.fl, agency: "", fresh: false }, fdn: { ...m.fdn, local: false, fresh: false, newHere: false }, acc: { ...m.acc, local: false, fresh: false, newHere: false } }));
  }

  /** A list that is loading, failed or isn't there. The filters keep their place above the words (the empty first
   *  slot stands for the count line), so the State select stays mounted and keeps focus. */
  function held(k: SourceKey, body: preact.ComponentChildren) {
    return (
      <>
        {null}
        {null}
        {full ? narrowBar(k, [], [], NOUN[k][1], true) : null}
        {body}
      </>
    );
  }

  /** A state with nothing to show, with the way back when it was picked here. */
  function awayNote(k: SourceKey, text: string) {
    return held(k, (
      <>
        <p class="note">{text}</p>
        {away ? <button type="button" class="link-btn" onClick={() => pickState("")}>Show {stName} again</button> : null}
      </>
    ));
  }

  /** What the state and county choices do to this tab, in words. */
  function placeNote(k: SourceKey) {
    if (!away && !county) return null;
    if (k === "fed") return <p class="quiet">Federal grants are nationwide, so state and county don't change this list. They apply to foundations and state programs.</p>;
    const word = countyWord(vst);
    const where = county ? countyPhrase(vst, county) : "";
    return (
      <>
        {away ? <p class="quiet">Showing {vName}. Your profile still says {stName}, and scores still count you as working there.</p> : null}
        {where ? <p class="quiet">{k === "fdn" || k === "acc"
          ? `Tax returns don't say which ${word} a foundation serves, so picking ${where} hides only company foundations limited to other places. To see only foundations with an address or a listed grant there, use that checkbox in the filters; the others may still give there.`
          : `${where} hides programs limited to other places. Statewide programs and ones that name no ${word} stay.`}</p> : null}
      </>
    );
  }

  /** What the filters leave, ordered around the likes and then the typed words (both leave scores alone). */
  function narrowed(k: SourceKey, entries: Entry[]): Entry[] {
    return searchOrder(arrangeByLikes(narrow(entries, cur(k)), likeMap[k]), q);
  }

  function setN(k: SourceKey, patch: Partial<Narrow>) {
    setNar({ ...nar, [k]: { ...nar[k], ...patch } });
  }

  /** The filters for one source: search, then a row of chips that apply at once, each with its count, then what
   *  they hide and "Showing N of M". Choices with several values (place, size, dates, agency) open a small panel. */
  function narrowBar(k: SourceKey, all: Entry[], shown: Entry[], noun: string, waiting = false) {
    const n = nar[k];
    const agencies = k === "fdn" || k === "acc" ? [] : [...new Set(all.map((e) => e.agency).filter(Boolean) as string[])].sort();
    const on = !waiting && (isNarrowed(cur(k)) || (k !== "fed" && away)); // nothing to count while there is no list
    const id = (s: string) => `${k}-${s}`;
    // Every count here is of strong and possible matches, the same pool the tab and the line under the filters count.
    const pool = all.filter((e) => e.tier !== "Long shot");
    const count = (f: (e: Entry) => unknown) => pool.filter(f).length;
    const newCount = pool.filter((e) => e.isNew).length;
    const since = etoSeen ? etoSeen.since : fresh[k]?.since;
    const onCount = filtersOn(k);
    const countyList = countyChoices(counties[vst]);
    const withRecord = fdnByCounty ? count((e) => !fdnByCounty.outside.has(e.key) && !fdnByCounty.unrecorded.has(e.key)) : null;
    type Flag = "apply" | "open" | "local" | "no501" | "cycle" | "corp" | "steady" | "firstTime" | "newHere" | "onRecord" | "fresh" | "canApply";
    const sizeLabel = n.size ? SIZE_BANDS[n.size]?.[0] : "";
    const reachLabel = n.reach === "state" ? `Mostly in ${STATE_NAMES[st] ?? st}` : n.reach === "national" ? "Nationally" : "";
    const placeLabel = [away ? vName : "", county ? readable(county) : ""].filter(Boolean).join(", ");
    // On a phone the chips fold behind the Filters button, but the ones that are on stay in view.
    const fold = (isOn: unknown) => (filtersOpen || isOn ? "chip-slot" : "chip-slot fold");
    // [filter, label, count, shown here]
    const chips: [Flag, string, number, boolean][] = k === "fdn" || k === "acc" ? [
      ["cycle", "Open, per its website", count((e) => e.cycle === "open" || e.cycle === "deadline"), pool.some((e) => e.cycle === "open" || e.cycle === "deadline")],
      ["onRecord", `Gave in ${county ? readable(county) : ""}`, withRecord ?? 0, Boolean(county)],
      ["local", "In your cities", count((e) => e.local), !away && pool.some((e) => e.local)],
      ["steady", "Gave every year", count((e) => e.steady), pool.some((e) => e.steady)],
      ["firstTime", "New grantees welcome", count((e) => e.firstTime), pool.some((e) => e.firstTime)],
      ["newHere", "Just started in your cities", count((e) => e.newHere), pool.some((e) => e.newHere)],
      ["apply", "Says how to apply", count((e) => e.publishesApply), k === "fdn"], // every foundation accepting applications does
      ["open", "Takes requests", count((e) => !e.closedToUnsolicited), k === "fdn"],
      ["no501", "No 501(c)(3) proof", count((e) => !e.asks501c3), applied.has_501c3 !== "Yes"],
      ["corp", "Company foundations", count((e) => e.corp), pool.some((e) => e.corp)],
    ] : [];
    // Every source: what a "Can we apply?" check says stops them. These filters are drawn on Pro's full results only.
    if (pool.some((e) => cannotApply(e.ready))) chips.push(["canApply", HIDE_CANNOT, count((e) => !cannotApply(e.ready)), true]);
    if (newCount && since) chips.push(["fresh", `New since ${etoSeen ? "ETO last looked" : "your last visit"} on ${fmtVisit(since)}`, newCount, true]);
    return (
      <div class={`narrow${filtersOpen ? " open" : ""}`}>
        <div class="narrow-row">
          <SearchBox id={id("q")} value={q} onInput={setQ} />
          <button type="button" class="btn narrow-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
            {filtersOpen ? "Hide filters" : "Filters"}{onCount ? ` (${onCount} on)` : ""}
          </button>
        </div>
        <div class="chips" role="group" aria-label={`Show only ${noun} that`}>
          <span class={fold(away || county)}>
            <PopChip id={id("p-place")} label="Place" value={placeLabel} on={Boolean(away || county)}>
              <div class="field">
                <label for={id("state")}>State</label>
                <select id={id("state")} value={away ? vst : ""} onChange={(e) => pickState((e.target as HTMLSelectElement).value)}>
                  <option value="">{stName} (your profile)</option>
                  {stateChoices(meta, st).map((c) => <option value={c} key={c}>{STATE_NAMES[c]}</option>)}
                </select>
              </div>
              <div class="field">
                <label for={id("county")}>{countyWord(vst).replace(/^./, (c) => c.toUpperCase())}</label>
                <select id={id("county")} value={county} disabled={!countyList.length} onChange={(e) => setPlace({ ...place, county: (e.target as HTMLSelectElement).value })}>
                  <option value="">Any {countyWord(vst)}</option>
                  {countyList.map(([v, label]) => <option value={v} key={v}>{label}</option>)}
                </select>
              </div>
            </PopChip>
          </span>
          {k !== "fl" ? (
            <span class={fold(n.size)}>
              <PopChip id={id("p-size")} label={k === "fed" ? "Award size" : "Typical grant"} value={sizeLabel} on={Boolean(n.size)}>
                <div class="field">
                  <label for={id("size")}>{k === "fed" ? "Award size" : "Typical grant"}</label>
                  <select id={id("size")} value={n.size} onChange={(e) => setN(k, { size: (e.target as HTMLSelectElement).value })}>
                    <option value="">Any size</option>
                    {Object.entries(SIZE_BANDS).map(([v, [label]]) => <option value={v} key={v}>{label}</option>)}
                  </select>
                </div>
              </PopChip>
            </span>
          ) : null}
          {k === "fed" ? (
            <span class={fold(n.before)}>
              <PopChip id={id("p-before")} label="Closes by" value={n.before ? fmtYmd(n.before) : ""} on={Boolean(n.before)}>
                <div class="field">
                  <label for={id("before")}>Closes by</label>
                  <input id={id("before")} type="date" value={n.before} onInput={(e) => setN(k, { before: (e.target as HTMLInputElement).value })} />
                </div>
              </PopChip>
            </span>
          ) : null}
          {k === "fdn" || k === "acc" ? (
            <span class={fold(n.reach)}>
              <PopChip id={id("p-reach")} label="Where it gives" value={reachLabel} on={Boolean(n.reach)}>
                <div class="field">
                  <label for={id("reach")}>Where it gives</label>
                  <select id={id("reach")} value={n.reach} onChange={(e) => setN(k, { reach: (e.target as HTMLSelectElement).value as Narrow["reach"] })}>
                    <option value="">Anywhere</option>
                    <option value="state">Mostly in {STATE_NAMES[st] ?? st}</option>
                    <option value="national">Nationally (5 or more states)</option>
                  </select>
                </div>
              </PopChip>
            </span>
          ) : null}
          {agencies.length > 1 ? (
            <span class={fold(n.agency)}>
              <PopChip id={id("p-agency")} label="Agency" value={n.agency} on={Boolean(n.agency)}>
                <div class="field">
                  <label for={id("agency")}>Agency</label>
                  <select id={id("agency")} value={n.agency} onChange={(e) => setN(k, { agency: (e.target as HTMLSelectElement).value })}>
                    <option value="">Any agency</option>
                    {agencies.map((a) => <option value={a} key={a}>{a}</option>)}
                  </select>
                </div>
              </PopChip>
            </span>
          ) : null}
          {chips.filter(([, , , show]) => show).map(([key, label, c]) => (
            <span class={fold(n[key])} key={key}>
              <Chip id={id(`c-${key}`)} on={Boolean(n[key])} label={label} count={waiting || c === pool.length ? null : c} onToggle={(v) => setN(k, { [key]: v })} />
            </span>
          ))}
        </div>
        <SearchCount id={id("q")} text={waiting ? "" : searchCount(q, shown.filter((e) => e.tier !== "Long shot").length)} />
        <TasteNote note={tasteNote(taste.state)} focusRef={tasteNoteRef}
                   undo={undoHide ? { text: `Hidden: ${undoHide.title}.`, run: () => { taste.hide(undoHide.key); setUndoHide(null); window.requestAnimationFrame(() => (document.getElementById(id("q")) as HTMLElement | null)?.focus({ preventScroll: true })); } } : null}
                   onReset={() => { taste.reset(); setUndoHide(null); window.requestAnimationFrame(() => (document.getElementById(id("q")) as HTMLElement | null)?.focus({ preventScroll: true })); }} />
        {placeNote(k)}
        {hiddenByProfile[k] ? (
          <p class="quiet">Your profile's filters hide {hiddenByProfile[k].toLocaleString("en-US")} {hiddenByProfile[k] === 1 ? NOUN[k][2] : NOUN[k][1]}.
            Change them under Your organization.</p>
        ) : null}
        {hiddenDone[k] ? (
          <p class="quiet">{hiddenDone[k] === 1 ? `1 ${NOUN[k][2]} you submitted is` : `${hiddenDone[k].toLocaleString("en-US")} ${NOUN[k][1]} you submitted are`} hidden here.{" "}
            <button type="button" class="link-btn" onClick={() => pickTab("shortlist")}>Open your shortlist</button></p>
        ) : null}
        {waiting ? null : (
          <Showing shown={shown.filter((e) => e.tier !== "Long shot").length} of={pool.length} noun={noun} narrowed={on}
                   onClear={() => { setQ(""); setPlace(NO_PLACE); setNar({ ...nar, [k]: NO_NARROW }); }} />
        )}
      </div>
    );
  }

  function fmtVisit(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "your last visit" : d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  }

  /** A preview tab: the counts, the matches shown here, and what an account or Pro opens. */
  function previewPanel(k: SourceKey) {
    const c = pv!.counts[k] ?? { strong: 0, possible: 0 };
    const shown = pv!.lists[k] ?? [];
    const matches = matchesShown(shown);
    const more = c.strong + c.possible - matches;
    const to = pv!.source;
    const caption = shown.length > FREE_SIZE ? "Your top matches for this profile, then more listings that are free."
      : matches ? `The top ${matches === 1 ? "match" : `${matches} matches`} for this profile.${matches < shown.length ? ` ${OWN_COUNTY_TOO}` : ""}`
      : shown.length ? OWN_COUNTY_ONLY
      : c.strong + c.possible && to ? <>The top matches for this profile are on the{" "}
        <button type="button" class="link-btn" onClick={() => openTab(to)}>{NOUN[to][0]}</button> tab.</>
      : k === "fed" ? (profile.keywords.length ? `${FED_NONE} ${FED_FEW}` : FED_FEW) : "";
    const view = meterView(meter, more);
    return (
      <>
        {tally(k, caption)}
        {view.line ? <p class="meter-line">{view.line}</p> : null}
        {shown.length ? <ResultList name={k} noun={NOUN[k][1]} entries={shown} preview {...markProps} taste={undefined} orderNote={undefined} unlock={meter ? unlock : undefined} /> : null}
        {view.after === "full" ? meterFullCard(k, meter!.resets) : view.after === "lock" ? lockCard(k, more, matches) : null}
        {k === "fdn" && pv!.prospects ? <FreeProspectSection data={pv!.prospects} stateName={stName} state={st} cities={cityList}
          kit={placeKit} busy={billBusy} onUpgrade={() => upgrade("pro")} /> : null}
      </>
    );
  }

  /** The month's full grants are used: an ordinary section after the list. No overlay, nothing hidden. */
  function meterFullCard(k: SourceKey, resets: string) {
    return (
      <section class="lock" aria-labelledby={`meter-${k}`}>
        <div class="lock-body">
          <h3 id={`meter-${k}`}>{METER_FULL_HEADING}</h3>
          <p>{meterFullText(resetDay(resets))}</p>
          <div class="lock-actions"><a class="link-btn" href="#/plans" onClick={() => track("plans_view")}>{COMPARE_PLANS}</a></div>
        </div>
      </section>
    );
  }

  function lockCard(k: SourceKey, more: number, matches: number) {
    const c = pv!.counts[k] ?? { strong: 0, possible: 0 };
    if (pv!.reason === "free") track("upgrade_shown:lock");
    const heading = lockHeading(c.strong, c.possible, [NOUN[k][2], NOUN[k][1]], matches); // own-county long shots aren't counted
    return (
      <section class="lock" aria-labelledby={`lock-${k}`}>
        <div class="lock-body">
          {pv!.reason === "visitor" ? (
            <>
              <h3 id={`lock-${k}`}>{heading}</h3>
              <p>{VISITOR_LOCK}</p>
              <p>{LOCK_PRICE}</p>
              <div class="lock-actions">
                <button type="button" class="btn primary" onClick={() => setSignInOpen(true)}>Make a free account</button>
                <button type="button" class="link-btn" onClick={() => setSignInOpen(true)}>I have an account</button>
                <a class="link-btn" href="#/plans" onClick={() => track("plans_view")}>{COMPARE_PLANS}</a>
              </div>
            </>
          ) : (
            <>
              <h3 id={`lock-${k}`}>{heading}</h3>
              <p>{meterView(meter, more, pv!.prospects?.sampleState === "shown").lockText}</p>
              <div class="lock-actions">
                <button type="button" class="btn primary" {...busyBtn(billBusy, () => upgrade("pro"))}>{GET_PRO_MONTH}</button>
                <button type="button" class="link-btn" {...busyBtn(billBusy, () => upgrade("pro", "year"))}>{GET_PRO_YEAR}</button>
                <a class="link-btn" href="#/plans" onClick={() => track("plans_view")}>{COMPARE_PLANS}</a>
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  function loading(what: string) {
    return <Skeleton label={what} />;
  }

  function federalPanel() {
    if (fed.state === "error") return <p class="error">The federal grant list could not be loaded right now. Try again in a few minutes.</p>;
    if (!fedEntries || fed.state !== "ready") return loading("Opening the federal grant list.");
    const updated = fed.data.fetchedAt ? fmtStamp(fed.data.fetchedAt) : "";
    const shown = narrowed("fed", fedEntries);
    const shownKeys = new Set(shown.map((e) => e.key));
    const picks = (fedScored ?? []).filter((s) => s.tier !== "Long shot" && shownKeys.has(`fed:${s.rec.id}`));
    return (
      <>
        {tally("fed", `${fed.data.records.length.toLocaleString("en-US")} open and forecasted federal opportunities that list nonprofits as eligible${updated ? `, updated ${updated}` : ""}.`
          + (strong.fed ? "" : ` ${FED_FEW}`), shown)}
        {!applied.registrations.includes("sam") ? (
          <p class="note">Federal applications need a free SAM.gov registration and a Unique Entity ID first, and approval can take several weeks. Start at <a href="https://sam.gov" target="_blank" rel="noopener">sam.gov<span class="sr-only"> (opens in a new tab)</span></a>.</p>
        ) : null}
        {narrowBar("fed", fedEntries, shown, "grants")}
        <details class="filters">
          <summary>More filters and how the score works</summary>
          <div class="filters-body">
            <label class="check">
              <input type="checkbox" checked={applied.include_forecasted}
                     onChange={(e) => { const v = (e.target as HTMLInputElement).checked; setApplied({ ...applied, include_forecasted: v }); setDraft({ ...draft, include_forecasted: v }); }} />
              <span>Include forecasts (not open yet)</span>
            </label>
            <div class="field">
              <label for="min-days">Hide deadlines sooner than <span class="num">{applied.min_days_left}</span> days</label>
              <input id="min-days" type="range" min={0} max={60} value={applied.min_days_left}
                     onChange={(e) => { const v = +(e.target as HTMLInputElement).value; setApplied({ ...applied, min_days_left: v }); setDraft({ ...draft, min_days_left: v }); }} />
            </div>
            <ul class="how">
              <li>Up to 70 points for how closely the grant's description matches your mission, compared with how your mission matches grants in general</li>
              <li>Up to 30 points for your key words, with rare words like <i>dyslexia</i> worth more than common ones like <i>children</i></li>
              <li>Points off for research grants, cost sharing you can't provide, award sizes far above your budget, a 501(c)(3) requirement you don't meet, and programs aimed at tribes, states, or embassies abroad</li>
              <li>A grant that uses none of your key words or related words is a long shot, however close its description is</li>
              <li>Strong is 60 and up, possible is 35 to 59</li>
            </ul>
          </div>
        </details>
        <ResultList name="fed" noun="grants" entries={shown} narrowed={isNarrowed(cur("fed"))} {...markProps} widen={widen()}
          sorts={[["Best fit", null],
            ["Closing soonest", (a, b) => (a.sortClose ?? Infinity) - (b.sortClose ?? Infinity)],
            ["Largest award", (a, b) => (b.sortAward ?? -Infinity) - (a.sortAward ?? -Infinity)]]}
          exports={picks.length ? (
            <div class="exports">
              <button type="button" class="btn" onClick={() => download("federal-matches.csv", toCsv(
                ["score", "tier", "title", "agency", "number", "status", "close_date", "award_floor", "award_ceiling", "cost_sharing", "reasons", "cautions", "url"],
                picks.map(({ rec: r, ...s }) => [s.score, s.tier, r.title, r.agency, r.number, r.status, r.close_date, r.award_floor, r.award_ceiling, r.cost_sharing, s.reasons.join("; "), s.cautions.join("; "), r.url])), "text/csv")}>
                <IconDownload />Download matches (CSV)
              </button>
              <button type="button" class="btn" onClick={() => download("grant-deadlines.ics", toIcs(picks), "text/calendar")}>
                <IconDownload />Add deadlines to your calendar (.ics)
              </button>
            </div>
          ) : null} />
      </>
    );
  }

  /** The county map for the foundations on screen: where they gave, by the same test as the "Gave in" chip. */
  function countyMap() {
    const shape = countyShapes[vst];
    const towns = counties[vst];
    if (!full || !shape || !towns || vfdnSrc?.state !== "ready" || !shownFdn) return null;
    const keys = new Set(shownFdn.filter((e) => e.tier !== "Long shot").map((e) => e.key));
    if (!keys.size) return null;
    return (
      <CountyMap shape={shape} counts={countyCounts(vst, keys)} mine={away ? new Set<string>() : profileCounties(applied.cities, towns)}
                 picked={county && nar.fdn.onRecord ? county : ""} stateName={vName} word={countyWord(vst)}
                 onPick={(c) => {
                   const same = county === c && nar.fdn.onRecord;
                   setPlace({ ...place, county: same ? "" : c });
                   setNar((m) => ({ ...m, fdn: { ...m.fdn, onRecord: !same } }));
                 }} />
    );
  }

  /** With no strong matches: words that would widen the list, from the focus areas of the profile's type of
   *  organization that aren't chosen yet. A click adds one to the profile as a draft; Update matches applies it. */
  function widen() {
    const type = ORG_TYPES.find((t) => t.id === draft.org_type);
    const ideas = (type?.focus ?? []).filter((f) => !draft.focus_areas.includes(f))
      .map((f) => FOCUS_AREAS.find((t) => t.id === f)).filter(Boolean).slice(0, 3) as { id: string; label: string }[];
    return (
      <div class="widen">
        <p>More specific key words usually help: name the program, who it serves and the place.{ideas.length ? " Or add one of these to your profile, then press Update matches:" : ""}</p>
        {ideas.length ? (
          <ul>
            {ideas.map((t) => (
              <li key={t.id}><button type="button" class="chip" onClick={() => {
                setDraft((d) => ({ ...d, focus_areas: d.focus_areas.includes(t.id) ? d.focus_areas : [...d.focus_areas, t.id] }));
                setStatus(`Added ${t.label.toLowerCase()} to your focus areas. Press Update matches to see the new list.`);
                setPhoneOpen(true);
              }}>Add {t.label.toLowerCase()}</button></li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  function foundationPanel() {
    if (!meta?.states.includes(vst)) return awayNote("fdn", `Foundation data for ${vName} isn't available yet.${away ? "" : " Federal grants still cover every state."}`);
    if (vfdnSrc?.state === "error") return awayNote("fdn", "The foundation list could not be loaded right now. Try again in a few minutes.");
    if (!shownFdn || vfdnSrc?.state !== "ready") return held("fdn", loading(`Opening the ${vName} foundation file.`));
    const recs = vfdnSrc.data.records;
    const kindCount = (k: string) => recs.filter((r) => (r.kind || "Private foundation") === k).length;
    const shown = narrowed("fdn", shownFdn);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fdn", `Scored from ${recs.length.toLocaleString("en-US")} grantmakers based in ${vst} or giving there, using their latest IRS returns. Most funders back groups they already know, so start with an introduction.`, shown)}
        {countyMap()}
        {(shownAcc?.length ?? 0) ? (
          <p class="quiet">{(shownAcc ?? []).filter((e) => e.tier !== "Long shot").length.toLocaleString("en-US")} more foundations say in their filings how to apply. They are in their own group, {" "}
            <button type="button" class="link-btn" onClick={() => pickTab("acc")}>Foundations taking applications</button>, so each foundation is listed once.</p>
        ) : null}
        {narrowBar("fdn", shownFdn, shown, "foundations")}
        <details class="filters">
          <summary>More filters and how the score works</summary>
          <div class="filters-body">
            <fieldset class="field">
              <legend class="label">Types</legend>
              {KINDS.map((k) => (
                <label class="check" key={k}>
                  <input type="checkbox" checked={fdnKinds.includes(k)}
                         onChange={(e) => setFdnKinds((e.target as HTMLInputElement).checked ? [...fdnKinds, k] : fdnKinds.filter((x) => x !== k))} />
                  <span>{k} <span class="quiet num">({kindCount(k).toLocaleString("en-US")})</span></span>
                </label>
              ))}
            </fieldset>
            <label class="check">
              <input type="checkbox" checked={fdnPre} onChange={(e) => setFdnPre((e.target as HTMLInputElement).checked)} />
              <span>Include foundations that say they fund preselected groups only</span>
            </label>
            <ul class="how">
              <li>Up to 75 points for fit: 60 for how closely its past grant purposes match your mission, 15 for your key words</li>
              <li>Up to 20 points for how much it gives in {st}, and more if it funds groups in your cities or is a community foundation serving your area</li>
              <li>Points off when its typical grant is large for your budget, when it says it doesn't take unsolicited requests or its website says it isn't taking new requests, or when it mostly gives scholarships</li>
              <li>A community foundation or United Way that gives in another part of {stName} than your cities loses points and is at most possible (when the page recognizes your cities)</li>
              <li>Scores stop at 100. Strong is 60 and up, possible is 35 to 59</li>
              <li>Data comes from the foundation's own tax return, usually one to two years old</li>
            </ul>
          </div>
        </details>
        <ResultList name="fdn" noun="foundations" entries={shown} narrowed={isNarrowed(cur("fdn"))} {...markProps} widen={widen()} place={placeFor}
          sorts={[["Best fit", null],
            [`Most grants in ${st}`, (a, b) => (b.sortInState ?? 0) - (a.sortInState ?? 0)],
            ["Largest typical grant", (a, b) => (b.sortMedian ?? -Infinity) - (a.sortMedian ?? -Infinity)]]}
          exports={picks.length ? (
            <div class="exports">
              <button type="button" class="btn" onClick={() => download("foundation-matches.csv", entriesCsv(picks), "text/csv")}>
                <IconDownload />Download foundation matches (CSV)
              </button>
            </div>
          ) : null} />
        {!blank ? <ProspectSection prospects={prospects} busy={prospectsBusy} on={showProspects} onToggle={setShowProspects} stateName={STATE_NAMES[st] ?? st}
          state={vst} cities={away ? [] : cityList} kit={placeKit} /> : null}
      </>
    );
  }

  /** The private foundations whose own filings say how to apply or give a deadline (src/accepting.ts). Not open calls: the
   *  foundation announced none, so the group is named for what it is and every card says where its facts come from. */
  function acceptingPanel() {
    if (!meta?.states.includes(vst)) return awayNote("acc", `Foundation data for ${vName} isn't available yet.${away ? "" : " Federal grants still cover every state."}`);
    if (vfdnSrc?.state === "error") return awayNote("acc", "The foundation list could not be loaded right now. Try again in a few minutes.");
    if (!shownAcc || vfdnSrc?.state !== "ready") return held("acc", loading(`Opening the ${vName} foundation file.`));
    const shown = narrowed("acc", shownAcc);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    const count = (kind: Entry["deadlineKind"]) => picks.filter((e) => e.deadlineKind === kind).length;
    const when = (e: Entry) => e.filingClose ?? e.sortClose ?? Infinity;
    const soon = (a: Entry, b: Entry) => (when(a) === when(b) ? 0 : when(a) < when(b) ? -1 : 1);
    return (
      <>
        {tally("acc", `Private foundations whose own IRS filing says how to apply or gives a deadline, and doesn't say it gives only to chosen groups. These are not open calls: none of them announced one, and each card says which tax year its facts come from. Confirm on the foundation's website before applying.`, shown)}
        {narrowBar("acc", shownAcc, shown, "foundations")}
        <p class="quiet">{count("date").toLocaleString("en-US")} have a deadline worked out from the filing, {count("rolling").toLocaleString("en-US")} say there is no set deadline, and
          the rest give no date we could read, so none is shown. Scores use the same rules as the Foundations tab.</p>
        <ResultList name="acc" noun="foundations taking applications" entries={shown} narrowed={isNarrowed(cur("acc"))} {...markProps} widen={widen()} place={placeFor}
          sorts={[["Best fit", null], ["Next deadline first", soon],
            [`Most grants in ${st}`, (a, b) => (b.sortInState ?? 0) - (a.sortInState ?? 0)],
            ["Largest typical grant", (a, b) => (b.sortMedian ?? -Infinity) - (a.sortMedian ?? -Infinity)]]}
          exports={picks.length ? (
            <div class="exports">
              <button type="button" class="btn" onClick={() => download("foundations-accepting-applications.csv", entriesCsv(picks), "text/csv")}>
                <IconDownload />Download foundations taking applications (CSV)
              </button>
            </div>
          ) : null} />
      </>
    );
  }

  /** Another state's open calls (grantmatch/california.py): each has its own dates, match and payment terms. A state
   *  with no catalog shows only its hand-kept county and city programs. */
  function callsPanel() {
    if (vfl.state === "error") return awayNote("fl", `${vName} program data could not be loaded right now. Try again in a few minutes.`);
    if (!shownFl || vfl.state !== "ready") return held("fl", loading(`Opening the ${vName} program list.`));
    const all = vfl.data.records;
    const info = meta?.programs?.[vst];
    const updated = vfl.data.fetchedAt ? fmtStamp(vfl.data.fetchedAt) : "";
    const shown = narrowed("fl", shownFl);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fl", vLocalOnly ? localTally(vName, all.length, Boolean(info?.local)) : callsTally(vst, vName, all, info, updated, meta?.nc?.[vst]), shown)}
        {null}
        {narrowBar("fl", shownFl, shown, "programs")}
        <details class="filters">
          <summary>How the score works</summary>
          <div class="filters-body">
            <ul class="how">
              <li>Up to 75 points for how closely the {vLocalOnly ? "program's" : "call's"} purpose matches your mission</li>
              <li>Up to 25 points for your key words in its title and purpose, with rare words worth more</li>
              {vLocalOnly ? <li>Points off for matching funds you can't provide</li>
                : <li>Points off for matching funds you can't provide, for loans, and for student aid paid to individuals or schools</li>}
              {vLocalOnly ? null : <li>A call that pays by reimbursement gets a caution, not a lower score</li>}
              {info?.local ? <li>County and city programs lose points when your cities are outside the area they serve, or when they require 501(c)(3) status you don't have yet</li> : null}
              {info?.local || vLocalOnly ? <li>Programs entered by hand lose points between rounds, when no application window is open or announced</li> : null}
              <li>Strong is 60 and up, possible is 35 to 59</li>
            </ul>
          </div>
        </details>
        <ResultList name="fl" noun="programs" entries={shown} narrowed={isNarrowed(cur("fl"))} {...markProps} widen={widen()}
          sorts={[["Best fit", null],
            ["Closing soonest", (a, b) => (a.sortClose ?? Infinity) - (b.sortClose ?? Infinity)]]}
          exports={picks.length ? (
            <div class="exports">
              <button type="button" class="btn" onClick={() => download(`${vName.toLowerCase().replace(/\s+/g, "-")}-matches.csv`, entriesCsv(picks), "text/csv")}>
                <IconDownload />Download {vName} matches (CSV)
              </button>
            </div>
          ) : null} />
      </>
    );
  }

  function floridaPanel() {
    if (vst !== "FL") return callsPanel();
    if (vfl.state === "error") return awayNote("fl", "Florida program data could not be loaded right now. Try again in a few minutes.");
    if (!shownFl || vfl.state !== "ready") return held("fl", loading("Opening the Florida program list."));
    const all = vfl.data.records;
    const stateAll = all.filter((r) => !r.level);
    const open = stateAll.filter((r) => r.nonprofit_eligible && !r.earmark).length;
    const county = all.length - stateAll.length;
    const shown = narrowed("fl", shownFl);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fl", meta?.florida_held ? floridaHeldTally(all.length, meta.florida_held) : `${open.toLocaleString("en-US")} of ${stateAll.length.toLocaleString("en-US")} Florida state programs (fiscal year ${vfl.data.fiscalYear}) are open to nonprofits${county ? `, plus ${county} program${county === 1 ? "" : "s"} with their own application windows (state agency calls, county and city grants, and community foundation cycles)` : ""}. Catalog programs are not open calls: check each agency's site for the next window.${meta?.florida_paused ? pausedNote("Florida", meta.florida_paused, vfl.data.fetchedAt ? fmtStamp(vfl.data.fetchedAt) : "", "program") : ""}`, shown)}
        {null}
        {narrowBar("fl", shownFl, shown, "programs")}
        <details class="filters">
          <summary>More filters and how the score works</summary>
          <div class="filters-body">
            <label class="check">
              <input type="checkbox" checked={flEar} onChange={(e) => setFlEar((e.target as HTMLInputElement).checked)} />
              <span>Include programs the Legislature set aside for named organizations</span>
            </label>
            <ul class="how">
              <li>Up to 75 points for how closely the program's objectives match your mission</li>
              <li>Up to 25 points for your key words in its title and objectives, with rare words worth more</li>
              <li>Points off for student aid paid to individuals or schools, and for programs the Legislature set aside for a named organization</li>
              <li>County programs lose points when your cities are outside the county they serve, or when they require 501(c)(3) status you don't have yet</li>
              <li>A county program for your own county gains points when it uses one of your key words or a related word; a free account sees it even when it is a long shot</li>
              <li>Strong is 60 and up, possible is 35 to 59</li>
            </ul>
          </div>
        </details>
        <ResultList name="fl" noun="programs" entries={shown} narrowed={isNarrowed(cur("fl"))} {...markProps} widen={widen()}
          exports={picks.length ? (
            <div class="exports">
              <button type="button" class="btn" onClick={() => download("florida-matches.csv", entriesCsv(picks), "text/csv")}>
                <IconDownload />Download Florida matches (CSV)
              </button>
            </div>
          ) : null} />
      </>
    );
  }
}

/** The rest of the profile (the federal filters) that doesn't decide whether it is still the example. */
function pickRest(f: ProfileForm): Partial<ProfileForm> {
  return { include_forecasted: f.include_forecasted, min_days_left: f.min_days_left, has_501c3: f.has_501c3,
    budget_band: f.budget_band, can_cost_share: f.can_cost_share };
}

function fmtStamp(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

const fmtYmd = (d: string) => fmtDate(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function ShortlistPanel({ list, listed, synced }: { list: Shortlist; listed: Listed; synced: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [moved, setMoved] = useState<{ key: string; text: string } | null>(null);
  // Changing a stage moves the entry to another group; keep focus on its stage control there.
  useEffect(() => { if (moved) document.getElementById(`stage-${moved.key}`)?.focus(); }, [moved]);
  if (!list.items.length) {
    return (
      <div class="tally">
        <h2>Your shortlist is empty</h2>
        <p class="quiet">Press Add to shortlist on any result to save it here. Move it to Applying when you start the application, and to Submitted once it is sent, so it stops showing in your results. {synced ? "Your shortlist is saved to your account, so it's the same wherever you sign in." : "The shortlist stays in this browser on this device, and nothing is sent anywhere."}</p>
      </div>
    );
  }
  const today = new Date();
  const groups = STAGES.map((s) => {
    const items = list.items.filter((e) => e.stage === s.id);
    return { ...s, items: s.id === "submitted" ? [...items].reverse() : byDeadline(items, listed) };
  }).filter((g) => g.items.length);
  const soon = comingUp(list.items, listed, today, 30);
  const ahead = list.items.some((x) => x.stage !== "submitted" && (deadline(x, listed)?.date ?? "") >= fmtIso(today));
  function move(e: Item, s: Stage) {
    list.stage(e.key, s);
    setMoved({ key: e.key, text: s === "submitted" ? "Moved to Submitted. It no longer shows in your results." : `Moved to ${STAGE_LABEL[s]}.` });
  }
  return (
    <>
      <div class="tally">
        <h2><strong>{list.items.length}</strong> on your shortlist</h2>
        <p class="quiet">{groups.map((g) => `${g.items.length} ${g.label.toLowerCase()}`).join(", ")}. {synced ? "Kept with your account, on every device." : "Kept in this browser on this device."} Scores are from when you added each one.</p>
        <p class="sr-only" role="status">{moved?.text ?? ""}</p>
      </div>
      <RequiredNotice keys={list.items.map((e) => e.key)} />
      {soon.length ? (
        <section class="coming-up" aria-labelledby="coming-up-h">
          <h3 id="coming-up-h" class="section-head">Coming up <span class="quiet">(next 30 days)</span></h3>
          <ul>
            {soon.map(({ item, days, d }) => (
              <li key={item.key} class={days < 0 ? "past" : days <= 7 ? "near" : ""}>
                <span class="when">{dueText(days)}</span>
                <a href={`#sl-${item.key}`}>{item.title}</a>
                <span class="quiet">{STAGE_LABEL[item.stage]}{d.own ? ", your deadline" : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {groups.map((g) => (
        <section class="stage-group" aria-labelledby={`stage-h-${g.id}`} key={g.id}>
          <h3 id={`stage-h-${g.id}`} class="section-head">{g.label} <span class="quiet">({g.items.length})</span></h3>
          {g.id === "submitted" ? <p class="quiet">These no longer show in your results. Set one back to Applying to see it there again.</p> : null}
          <ol class="entries">
            {g.items.map((e) => (
              <li key={e.key}><EntryView e={e} marked onMark={list.toggle} id={`sl-${e.key}`}
                stage={<StagePicker e={e} listed={listed} today={today} onChange={(s) => move(e, s)} onDue={(d) => list.due(e.key, d)} />} /></li>
            ))}
          </ol>
        </section>
      ))}
      <div class="exports">
        {ahead ? (
          <button type="button" class="btn" onClick={() => download("shortlist-deadlines.ics", shortlistIcs(list.items, listed, today), "text/calendar")}>
            <IconDownload />Add shortlist deadlines to your calendar (.ics)
          </button>
        ) : null}
        <button type="button" class="btn" onClick={() => download("shortlist.csv", entriesCsv(list.items, true), "text/csv")}>
          <IconDownload />Download your shortlist (CSV)
        </button>
        <button type="button" class="btn" onClick={() => download("shortlist-summaries.txt", summariesFile(list.items), "text/plain")}>
          <IconDownload />Download one-page summaries (.txt)
        </button>
        {confirm ? (
          <span class="confirm" role="alert">Remove all {list.items.length}?
            <button type="button" class="btn" onClick={() => { list.clear(); setConfirm(false); }}>Clear the shortlist</button>
            <button type="button" class="btn" onClick={() => setConfirm(false)}>Keep it</button>
          </span>
        ) : <button type="button" class="btn quiet-btn" onClick={() => setConfirm(true)}>Clear the shortlist</button>}
      </div>
      {ahead ? <p class="quiet">The calendar file reminds you two weeks and three days before each deadline. Download it again after you change a date.</p> : null}
    </>
  );
}

function StagePicker({ e, listed, today, onChange, onDue }: {
  e: Item; listed: Listed; today: Date; onChange: (s: Stage) => void; onDue: (d: string) => void;
}) {
  const since = STAGES.find((s) => s.id === e.stage)?.since;
  const d = deadline(e, listed);
  const open = e.stage !== "submitted";
  const now = listed.get(e.key);
  return (
    <div class="stage-box">
      <div class="stage-row">
        <label class="stage">Stage<span class="sr-only"> for {e.title}</span>
          <select id={`stage-${e.key}`} value={e.stage} onChange={(ev) => onChange((ev.target as HTMLSelectElement).value as Stage)}>
            {STAGES.map((s) => <option value={s.id} key={s.id}>{s.label}</option>)}
          </select>
        </label>
        {e.stageAt ? <span class="quiet">{since} {fmtStamp(e.stageAt)}</span> : null}
      </div>
      {open ? (
        <div class="stage-row">
          <label class="stage">Your deadline<span class="sr-only"> for {e.title}</span>
            <input type="date" value={e.due ?? ""} onChange={(ev) => onDue((ev.target as HTMLInputElement).value)} />
          </label>
          {d?.date ? (
            <span class={`due${daysUntil(d.date, today) <= 7 ? " near" : ""}`}>{dueText(daysUntil(d.date, today))}{d.own ? "" : ` (${fmtYmd(d.date)})`}</span>
          ) : <span class="quiet">Set a date to see it under Coming up.</span>}
        </div>
      ) : null}
      {open && d?.gone ? (
        <p class="due-note"><IconAlert /><span>No longer listed on Grants.gov. It may have closed or been withdrawn; check the notice.</span></p>
      ) : open && d?.changedFrom && typeof now === "string" ? (
        <p class="due-note"><IconAlert /><span>Grants.gov moved the deadline from {fmtYmd(d.changedFrom)} to {fmtYmd(now)}.</span></p>
      ) : null}
    </div>
  );
}

/** Before a search: how it works, what it searches, the plans (for visitors and Free accounts) and who makes it. */
function BlankSteps({ firstRun, plans, onUpgrade }: { firstRun: boolean; plans: boolean; onUpgrade: () => void }) {
  const openCoverage = (ev: Event) => {
    const d = document.getElementById("coverage") as HTMLDetailsElement | null;
    if (!d) return;
    ev.preventDefault();
    d.open = true;
    d.scrollIntoView({ block: "start" });
    d.querySelector("summary")?.focus();
  };
  return (
    <div class="first-sections">
      <section class="how-it-works" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <ol>
          <li><span><strong>Describe your work</strong> {firstRun ? "above" : "under Your organization"}: who you serve, where, and what you do for them.</span></li>
          <li><span><strong>We read the funders' own records</strong>: federal notices, state catalogs and foundation tax returns. Each one gets a score from 0 to 100 against your mission.</span></li>
          <li><span><strong>Every match says why it fits</strong>, and what to check first.</span></li>
        </ol>
        <p class="quiet">Your mission is read here in your browser. Your profile then goes to Grant Matcher's search server to rank the grants, and isn't saved there.</p>
      </section>
      <section class="first-section" aria-labelledby="what-h">
        <h2 id="what-h">What we search</h2>
        <ul class="ring-list">
          <li>Federal grants from Grants.gov, for the whole country.</li>
          <li>Private and community foundations in every state, from their IRS returns.</li>
          <li>State and local programs where we have them.</li>
        </ul>
        <p><a href="#coverage" onClick={openCoverage}>See what we cover in your state</a></p>
      </section>
      {plans ? (
        <section class="first-section" aria-labelledby="plans-h">
          <h2 id="plans-h">Plans</h2>
          <ul class="plan-cards">
            {PLAN_CARDS.map((c) => (
              <li key={c.name} class={c.pick ? "plan-card pick" : "plan-card"}>
                <h3>{c.name}</h3>
                <p class="plan-price">{c.price}</p>
                <p>{c.line}</p>
              </li>
            ))}
          </ul>
          <p class="plan-links">
            <button type="button" class="btn primary-inline" onClick={onUpgrade}>Get Pro</button>
            <a href="#/plans">{COMPARE_PLANS}</a>
          </p>
        </section>
      ) : null}
      <section class="first-section" aria-labelledby="who-h">
        <h2 id="who-h">Who runs Grant Matcher</h2>
        <p>{WHO_RUNS_IT}</p>
        <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
        <p class="quiet">{NOTICE}</p>
      </section>
    </div>
  );
}

/** The model download, the first time: a real progress bar in the band, drawn like the score rule. */
/** `first`: the model isn't in this browser yet, so this really is a download (a cached model reports progress too). */
function ModelProgress({ dl, first }: { dl: { loaded: number; total: number }; first: boolean }) {
  const mb = (b: number) => Math.round(b / 1e6);
  return (
    <div class="model" role="status">
      <p id="model-l">Getting the matching model ready: <span class="fig">{mb(dl.loaded)}</span> of <span class="fig">{mb(dl.total)}</span> MB.{first ? ` ${FIRST_TIME}` : ""}</p>
      <progress max={dl.total} value={dl.loaded} aria-labelledby="model-l" />
    </div>
  );
}

/** The answer's number, in the serif, counting to a new total. */
function AnswerCount({ n }: { n: number }) {
  const shown = useCountUp(n, 320);
  // The live region hears the final number once; the counting digits are for the eye.
  return <span class="answer-n"><span aria-hidden="true">{shown.toLocaleString("en-US")}</span><span class="sr-only">{n.toLocaleString("en-US")}</span></span>;
}

function Checklist({ state, local, floridaHeld }: { state: string; local: boolean; floridaHeld: boolean }) {
  return (
    <div class="checklist">
      <h2>Getting ready to apply</h2>
      <h3>For any funder</h3>
      <ol>
        <li><strong>Your IRS determination letter</strong> showing 501(c)(3) status.</li>
        <li><strong>A one-page organization summary:</strong> mission, programs, who you serve, and the results you track.</li>
        <li><strong>A simple annual budget</strong> and, for larger requests, your most recent financial statements.</li>
        <li><strong>Your board list</strong> and a short bio for your director.</li>
      </ol>
      <h3>For federal grants</h3>
      <p>These registrations take weeks, so start early.</p>
      <ol>
        <li><strong>SAM.gov registration and a Unique Entity ID (UEI).</strong> Free, required for every federal applicant, and renewed every year. Start at <a href="https://sam.gov" target="_blank" rel="noopener">sam.gov</a>.</li>
        <li><strong>A Grants.gov applicant account</strong> linked to your organization. See <a href="https://www.grants.gov/applicants/applicant-registration" target="_blank" rel="noopener">Grants.gov applicant registration</a>.</li>
      </ol>
      <h3>For foundations</h3>
      <ul>
        <li>Read the "How to apply" notes. Many want a short letter of inquiry first, not a full proposal.</li>
        <li>Look at who they funded last year. If they fund groups like yours near you, mention that connection.</li>
        <li>Community foundations in your county are often the best first call, and many run small grant cycles for new nonprofits.</li>
      </ul>
      {state === "CA" ? (
        <>
          <h3>For California state grants</h3>
          <ul>
            <li>Most California calls pay by reimbursement: you spend first and are paid back, so plan your cash before you apply.</li>
            <li>Many have no set deadline. Open the grant page on each call for its current rules before you start.</li>
            <li>Some ask for a letter of intent first. "How to apply" on each call says so.</li>
          </ul>
        </>
      ) : null}
      {state === "IL" ? (
        <>
          <h3>For Illinois state grants</h3>
          <ul>
            <li>Illinois requires every applicant to register and pre-qualify in the GATA Grantee Portal before applying. Start at <a href="https://gata.illinois.gov" target="_blank" rel="noopener">gata.illinois.gov</a>; it can take a few weeks.</li>
            <li>Each notice has its own window and rules. Open the notice from each grant for the current version.</li>
            <li>Programs that don't post a notice to the state's list, such as the Illinois Arts Council's, Illinois Humanities' and the Attorney General's crime victim grants, are entered by hand from each program's page, with the date they were checked.</li>
          </ul>
        </>
      ) : null}
      {state === "IA" ? (
        <>
          <h3>For Iowa state grants</h3>
          <ul>
            <li>Iowa applications go through <a href="https://www.iowagrants.gov" target="_blank" rel="noopener">IowaGrants.gov</a>. Register for an account well before the deadline.</li>
            <li>Iowa's listing doesn't say who may apply, so it is read from each description. When a grant says "read the notice", check the RFP before you start.</li>
            <li>Programs that apply outside IowaGrants, such as the Iowa Arts Council's grants and the State Historical Society's Historical Resource Development Program, are entered by hand from each program's page, with the date they were checked.</li>
          </ul>
        </>
      ) : null}
      {state === "OH" ? (
        <>
          <h3>For Ohio state grants</h3>
          <ul>
            <li>Most Ohio state grants are applied for through the Ohio Grants Portal with an OH|ID account. Create one at <a href="https://ohid.ohio.gov" target="_blank" rel="noopener">ohid.ohio.gov</a> before the deadline week.</li>
            <li>Each opportunity has its own window and rules. Open the opportunity from each grant for the current version.</li>
            <li>Programs that don't post to the state's list, such as the OneOhio Recovery Foundation's regional grants, are entered by hand from each program's page, with the date they were checked.</li>
          </ul>
        </>
      ) : null}
      {state === "WV" ? (
        <>
          <h3>For West Virginia state grants</h3>
          <ul>
            <li>These come from the grants.wv.gov list, which each agency keeps. It is never cleared out, so listings past their due date, and old ones with no due date, are left out. Open each listing's agency page for the current round.</li>
            <li>Who may apply is the state's own wording on each listing. When it says "read the notice", check the agency's guidelines before you start.</li>
          </ul>
        </>
      ) : null}
      {state === "NJ" ? (
        <>
          <h3>For New Jersey state grants</h3>
          <ul>
            <li>These come from the Treasury Grants Office's list of state grant opportunities. It gives each call's title, agency, link and deadline, but not who may apply, so read the notice on each one before you start.</li>
            <li>The Treasury says its list isn't complete; agencies also post calls on their own pages.</li>
          </ul>
        </>
      ) : null}
      {state === "NY" ? (
        <>
          <h3>For New York state grants</h3>
          <ul>
            <li>These come from the Statewide Financial System's public search for grant opportunities. It has no link to a single opportunity, so each card links the search page: look up the Event ID shown on the card.</li>
            <li>The list shows no description or award amount; open the opportunity there for details.</li>
            <li>The state's list cuts titles at 50 characters and shows most agencies as codes.</li>
            <li>Applying usually takes access to the Statewide Financial System. <a href="https://grantsmanagement.ny.gov" target="_blank" rel="noopener">New York's Grants Management site<span class="sr-only"> (opens in a new tab)</span></a> explains how to register.</li>
          </ul>
        </>
      ) : null}
      {state === "DC" ? (
        <>
          <h3>For District of Columbia grants</h3>
          <ul>
            <li>These come from the District Grants Clearinghouse. It gives each notice's title, agency, documents and deadline, but not who may apply, so read the notice on each one before you start.</li>
            <li>The listings are DC.gov content, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0<span class="sr-only"> (opens in a new tab)</span></a> and reformatted here.</li>
          </ul>
        </>
      ) : null}
      {state === "MN" ? (
        <>
          <h3>For Minnesota state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Department of Health's open grants page and the Office of Justice Programs' funding page are read; other Minnesota agencies post calls on their own pages.</li>
            <li>Some calls ask for a letter or notice of intent by an earlier date. "How to apply" on the card says so.</li>
          </ul>
        </>
      ) : null}
      {state === "AR" ? (
        <>
          <h3>For Arkansas state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Arkansas Arts Council's art grants page is read, one agency; other Arkansas agencies post calls on their own pages.</li>
            <li>General Operating Support, the Arts in Education major grants and Arts on Tour are read. Mini grants and artist grants aren't. New General Operating Support applicants send a letter of intent by an earlier date; "How to apply" on the card says so.</li>
          </ul>
        </>
      ) : null}
      {state === "MD" ? (
        <>
          <h3>For Maryland state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the short State Grants table on the Maryland Department of Commerce's nonprofit page is read; many state grants aren't on it.</li>
            <li>The table gives each call's agency, name, link and due date, but not who may apply or what it pays, so read the notice on each one before you start.</li>
          </ul>
        </>
      ) : null}
      {state === "MO" ? (
        <>
          <h3>For Missouri state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Department of Natural Resources' grant notices, the Arts Council's grant pages and ServMO's grant page are read.</li>
            <li>Some of these are loans, which the card says. ServMO's page doesn't say who may apply, so read the notice. A ServMO call may need a Notice of Intent first; "How to apply" gives its date.</li>
          </ul>
        </>
      ) : null}
      {state === "KY" ? (
        <>
          <h3>For Kentucky state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Kentucky Arts Council's grant pages are read, one agency; other Kentucky agencies post calls on their own pages.</li>
            <li>Operating grants have revenue limits and other entry rules; "Who can apply" on the card lists them. Grants for schools only aren't shown.</li>
          </ul>
        </>
      ) : null}
      {state === "MT" ? (
        <>
          <h3>For Montana state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Montana Arts Council's grant pages are read, one agency; other Montana agencies post calls on their own pages.</li>
            <li>Arts education grants, Arts in Health and Strategic Investment Grants are read. The apprenticeship for individual artists isn't. Strategic Investment Grants are due every month; "How to apply" on the card gives the day.</li>
          </ul>
        </>
      ) : null}
      {state === "WY" ? (
        <>
          <h3>For Wyoming state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Wyoming Arts Council's grant pages are read, one agency; other Wyoming agencies post calls on their own pages.</li>
            <li>A call may not be open yet. "How to apply" on the card gives the date applications open.</li>
          </ul>
        </>
      ) : null}
      {state === "NC" ? (
        <>
          <h3>For North Carolina state grants</h3>
          <ul>
            <li>Listings from the NC.gov Grant Opportunities table are below your matches. It lists standing programs, not dated calls: open the agency's page for the current round, its dates and who may apply.</li>
                        <li>Facts only. See the source for full details.</li>
          </ul>
        </>
      ) : null}
      {state === "WA" ? (
        <>
          <h3>For Washington state grants</h3>
          <ul>
            <li>These are the state-funded listings on FundHubWA, the Department of Commerce's funding portal, shown below your matches as facts only. Its federal listings are on the federal list.</li>
            <li>A listing with no closing date is rolling or open until the money is spent; open the source page for the current window.</li>
            <li>Facts only. See the source for full details.</li>
          </ul>
        </>
      ) : null}
      {state === "WI" ? (
        <>
          <h3>For Wisconsin state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Department of Health Services' list of current grant solicitations is read, one agency; other Wisconsin agencies post calls on their own pages.</li>
            <li>Facts only. See the source for full details.</li>
          </ul>
        </>
      ) : null}
      {state === "MI" ? (
        <>
          <h3>For Michigan state grants</h3>
          <ul>
            <li>These come from the MI Funding Hub's grant pages, read a few at a time each week, so this list fills in over several weeks and isn't every Michigan call. Federal listings on the Hub are left to the federal list.</li>
            <li>Who may apply is the Hub's own list for each grant. When it says nothing, read the notice before you start.</li>
          </ul>
        </>
      ) : null}
      {state === "TX" ? (
        <>
          <h3>For Texas state grants</h3>
          <ul>
            <li>This isn't a statewide list. Only the Health and Human Services Commission's Request for Applications table and the grant notices in the Texas Register's In Addition section are read; other Texas agencies post calls on their own pages.</li>
            <li>Neither list gives who may apply in a field, so a card quotes the notice where it says. When it says nothing, read the notice. Listings from the Health and Human Services Commission are not endorsed by the State of Texas or any state agency.</li>
          </ul>
        </>
      ) : null}
      {local ? (
        <>
          <h3>For county and city programs</h3>
          <ul>
            <li>These are entered by hand from each program's own page, with the date they were checked. They are a partial list, not every county or city. Confirm the dates, rules and service area there before you apply.</li>
            <li>Many take one round a year. A card marked "Between rounds" has no window open or announced; its Deadlines line says what the page gave.</li>
          </ul>
        </>
      ) : null}
      {state === "FL" ? <h3>{floridaHeld ? "For Florida programs" : "For Florida state programs"}</h3> : null}
      {state === "FL" ? <ul>
        {floridaHeld ? <li>The Florida state catalog is off this site until the Department of Financial Services gives written permission. The programs here are entered by hand.</li> : null}
        <li>The state pays grants and contracts to registered vendors. Register at <a href="https://vendor.myfloridamarketplace.com/" target="_blank" rel="noopener">MyFloridaMarketPlace</a> and keep a Florida Substitute W-9 on file with the Department of Financial Services.</li>
        <li>Each agency posts its own application windows. Use the agency link on each program to find the next one.</li>
        <li>County programs are entered by hand from each county's own page, with the date they were checked. Confirm the dates and rules there before you apply.</li>
      </ul> : null}
    </div>
  );
}

function Footer({ meta, state }: { meta: Meta | null; state: string }) {
  return (
    <footer class="footer">
      <nav class="sbr-links" aria-label="Solutions by Rich">
        <span class="sbr-links-h">Solutions by Rich</span>
        <a href="https://solutionsbyrich.com/">Home</a>
        <a href="https://solutionsbyrich.com/seo/">SEO</a>
        <a href="https://solutionsbyrich.com/websites/">Websites</a>
        <a href="https://solutionsbyrich.com/ai-automation/">AI automation</a>
        <a href="https://solutionsbyrich.com/contact/">Contact</a>
      </nav>
      <CoverageNote meta={meta} state={state} />
      <p>{NOTICE}</p>
      <p>Scores are a starting point for your own review, not a guarantee of eligibility. Your profile is sent to Grant Matcher's search server to rank the grants and isn't saved there. Your shortlist stays in this browser, unless you save your profile and shortlist to your account.</p>
      <PostLinks />
      <LegalLinks />
      <p>Source code: <a href="https://github.com/RendellRich/grant-matcher">github.com/RendellRich/grant-matcher</a></p>
      <p class="operator">{OPERATOR} <span aria-hidden="true">&middot;</span><span class="sr-only">,</span> <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </footer>
  );
}
