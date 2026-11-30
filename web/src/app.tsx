import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { SyncNote, useAccountSync } from "./accountsync";
import { PlanNote } from "./plannote";
import { ClientBar } from "./clients";
import { parseWorkspace, readOwnProfile, writeOwnProfile } from "./sync";
import { billing, clearUpgrade, currentSession, etoSignIn, isPaid, myWorkspace, PLANS_URL, takeSignInReturn, saveUpgrade, search, signOut, takeUpgradedParam, takeUpgradeParam, takeEmailOffParam, watchSession, type FileLink, type Gate, type Interval } from "./access";
import {
  loadCounties, loadExamples, loadLinked, loadMeta, callsTally, localTally, pausedNote, grantsPhrase, noCatalogNote, programsFile, shownSources,
  type Example, type Meta, type Source,
} from "./data";
import { embedMission } from "./embed";
import {
  isNarrowed, narrow, NO_NARROW, profileNarrow, siteHref, SIZE_BANDS, type Entry, type Narrow, type SourceKey,
} from "./entries";
import { download, entriesCsv, toCsv, toIcs } from "./exports";
import { summariesFile } from "./summary";
import { exampleForm, ProfileFormView } from "./form";
import { CoverageNote } from "./coverage";
import { Funders } from "./funderlist";
import { BLANK, expandCities, parseProfile, sameForm, STATE_NAMES, type ProfileForm } from "./profile";
import { federalEntries, isBlank, KINDS, queryText, rankFlorida, rankFoundations, toProfile } from "./rank";
import {
  closeDate, fmtDate, scoreFederal,
  type FederalRec, type FloridaRec, type FoundationRec, type Profile,
} from "./score";
import { SignIn } from "./signin";
import { EmailOff, WeeklyEmail } from "./weekly";
import { ProspectSection } from "./prospectlist";
import { rankProspects } from "./prospects";
import { countyChoices, countyPhrase, countyWord, foundationsByCounty, programsOutside, stateChoices } from "./placefilter";
import { EntryView, IconAlert, IconDownload, IconMark, RequiredNotice, ResultList, type MarkAction } from "./ui";
import { embedParent, listen, loadedLabel, payloadFor, post, PROTOCOL, type Incoming, type LoadedFrom, type PipelineItem } from "./parent";
import { markNew, markOrgNew, newSince, strongKeys, type Fresh, type OrgSeen } from "./seen";
import {
  byDeadline, comingUp, deadline, dropSubmitted, dueText, daysUntil, listedNow, parseShortlist, setDue, setStage, shortlistIcs,
  STAGE_LABEL, STAGES, submittedKeys, toggle as toggleItem, type Item, type Listed, type Stage, reminderItems,
} from "./shortlist";
import { similarities } from "./vectors";

const NOTICE = "This product uses the Grants.gov API but is not endorsed or certified by the U.S. Department of Health and Human Services.";
// The state tab is named for the profile's state: "Florida programs", "California programs".
// "District of Columbia" doesn't fit a phone's two-by-two tabs, so its short label is "DC".
const shortName = (k: string, state: string) => (k === "fl" ? (state === "District of Columbia" ? "DC" : state) : { fdn: "Foundations", fed: "Federal", shortlist: "Shortlist" }[k] ?? k);
// A state with no state catalog but hand-kept county and city programs says "local", never just "programs".
const nouns = (state: string, localOnly = false): Record<SourceKey, [string, string, string]> => ({
  fl: localOnly ? [`${state} local programs`, `${state} local programs`, `${state} local program`]
    : [`${state} programs`, `${state} programs`, `${state} program`],
  fdn: ["Foundations", "foundations", "foundation"],
  fed: ["Federal grants", "federal grants", "federal grant"],
});

type Loaded<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error" };

const n = (count: number, one: string, many: string) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

const NO_KEYS = new Set<string>();
const NO_PLACE = { state: "", county: "" }; // "": the profile's state, any county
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
    toggle: (e: Entry) => save(toggleItem(items, e)),
    stage: (key: string, s: Stage) => save(setStage(items, key, s)),
    due: (key: string, d: string) => save(setDue(items, key, d)),
    clear: () => { setItems([]); try { localStorage.removeItem("gm-shortlist"); } catch { /* */ } },
    replace: (next: Item[]) => save(next), // the account's copy (accountsync.tsx)
  };
}
type Shortlist = ReturnType<typeof useShortlist>;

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
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [etoNote, setEtoNote] = useState(""); // why ETO's automatic sign-in didn't happen
  // False until the saved sign-in has been read, so a signed-in visitor isn't asked to sign in while it loads.
  const [sessionKnown, setSessionKnown] = useState(false);
  const versions = useRef<Record<string, string>>({});
  useEffect(() => watchSession((e) => { setEmail(e); setSessionKnown(true); }), []);
  // Billing: a plan picked on the pricing page waits through sign-in; coming back from Stripe, the page asks
  // again a few times until the webhook has switched the plan on.
  const [billNote, setBillNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [billBusy, setBillBusy] = useState(false);
  const [recheck, setRecheck] = useState(0);
  const pendingUpgrade = useRef(takeUpgradeParam());
  const upgraded = useRef(takeUpgradedParam());
  const [emailOffLink] = useState(takeEmailOffParam);
  const [signInProblem] = useState(takeSignInReturn);
  async function upgrade(plan: "pro" | "consultant" = "pro", interval: Interval = "month") {
    if (!email) { pendingUpgrade.current = { plan, interval }; saveUpgrade({ plan, interval }); setSignInOpen(true); return; }
    setBillBusy(true); setBillNote(null);
    const problem = await billing("checkout", plan, interval);
    if (problem) { setBillBusy(false); setBillNote({ ok: false, text: problem }); }
  }
  async function managePlan() {
    setBillBusy(true); setBillNote(null);
    const problem = await billing("portal");
    if (problem) { setBillBusy(false); setBillNote({ ok: false, text: problem }); }
  }
  useEffect(() => {
    const picked = pendingUpgrade.current;
    if (!picked || !sessionKnown) return;
    if (!email) { setSignInOpen(true); return; }
    setSignInOpen(false);
    pendingUpgrade.current = null;
    clearUpgrade();
    void upgrade(picked.plan, picked.interval);
  }, [email, sessionKnown]);
  useEffect(() => {
    if (upgraded.current) setBillNote({ ok: true, text: "Thanks for upgrading. Your full results will appear here in a few seconds." });
  }, []);

  const [exampleKey, setExampleKey] = useState("literacy");
  const [loadedFrom, setLoadedFrom] = useState<LoadedFrom>("file");
  const [draft, setDraft] = useState<ProfileForm>(BLANK);
  const [applied, setApplied] = useState<ProfileForm>(BLANK);
  const [vector, setVector] = useState<number[] | null>(null);
  // The profile on screen is the person's own (searched with, or loaded from their account), not an example.
  const [ownProfile, setOwnProfile] = useState(false);
  const appliedRef = useRef<ProfileForm>(BLANK);
  const vectorRef = useRef<number[] | null>(null);
  const searched = useRef(false); // the person pressed Update matches this visit
  const fromAccount = useRef(false); // the account's saved profile is on screen; the example must not replace it
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [modelFailed, setModelFailed] = useState(false);

  const [fdnKinds, setFdnKinds] = useState<string[]>(KINDS);
  const [fdnPre, setFdnPre] = useState(false);
  const [flEar, setFlEar] = useState(false);
  // Filters narrow what is shown; they never change a score. The search words apply on every tab.
  const [q, setQ] = useState("");
  const [nar, setNar] = useState<Record<SourceKey, Narrow>>({ fed: NO_NARROW, fdn: NO_NARROW, fl: NO_NARROW });
  const [filtersOpen, setFiltersOpen] = useState(false); // phones fold the filters under one button
  const [tab, setTab] = useState<string>("");
  const [order, setOrder] = useState<SourceKey[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const shortlist = useShortlist();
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
      const first = ex.literacy ?? Object.values(ex)[0];
      const f = exampleForm(first);
      setDraft(f); setApplied(f); setVector(first.vector);
    }).catch(() => setExamples({}));
  }, []);

  const st = applied.state;
  const stName = STATE_NAMES[st] ?? st;
  const localOnly = Boolean(meta?.programs?.[st]?.local_only);
  // Hand-kept state programs only (no county or city ones) aren't "local".
  const handState = localOnly && (!meta?.programs?.[st]?.local || Boolean(meta?.programs?.[st]?.mixed));
  const HOME_NOUN = nouns(stName, localOnly && !handState);
  // The state tab follows the profile's state: Florida's catalog and county programs, or another state's open calls.
  const progFile = programsFile(meta, st);
  const hasProgs = Boolean(progFile);
  // A state with no catalog gets a plain line where its tab would be, not an empty tab. With hand-kept county and city
  // programs it has a tab too, and the line says that is all the tab holds.
  const noCatalog = noCatalogNote(meta, st, stName);
  const fl: Loaded<Source<FloridaRec>> = progs[st] ?? { state: "loading" };

  // Ask the gate whenever the search could change. It counts a search once, so refining one costs nothing.
  const blankNow = isBlank(applied);
  useEffect(() => {
    if (blankNow) { setGate({ state: "idle" }); setChecking(false); return; }
    const ctl = new AbortController();
    setChecking(true);
    const timer = window.setTimeout(() => {
      search(applied, vector, ctl.signal)
        .then((g) => { if (!ctl.signal.aborted) { setGate(g); setChecking(false); } })
        .catch(() => { if (!ctl.signal.aborted) { setGate({ state: "error", message: "Search is unavailable right now. Check your connection and try again." }); setChecking(false); } });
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
  // Once the account shows as paid, it stays so for this sign-in, so a search in flight doesn't stop saving.
  const [paidFor, setPaidFor] = useState<string | null>(null);
  useEffect(() => { if (!email) setPaidFor(null); else if (isPaid(plan)) setPaidFor(email); }, [email, plan]);
  // After checkout, ask again every few seconds (up to about half a minute) until the plan shows as paid.
  useEffect(() => {
    if (!upgraded.current || !email) return;
    if (full) { upgraded.current = false; setBillNote({ ok: true, text: "Your plan is active. Every match is open now." }); return; }
    if (recheck >= 10) { upgraded.current = false; setBillNote({ ok: false, text: "Your payment went through, but the plan hasn't switched on yet. Reload the page in a minute, or email ren@solutionsbyrich.com." }); return; }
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
  useEffect(() => { if (!county) setNar((m) => (m.fdn.onRecord ? { ...m, fdn: { ...m.fdn, onRecord: false } } : m)); }, [county]);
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
  function needCounties(s: string) {
    if (s in counties) return;
    setCounties((m) => ({ ...m, [s]: null }));
    loadCounties(s).then((c) => setCounties((m) => ({ ...m, [s]: c }))).catch(() => undefined);
  }
  useEffect(() => needCounties(st), [st]);
  const cityList = useMemo(() => expandCities(applied.cities, counties[st] ?? null), [applied.cities, counties, st]);

  // ---------- scoring ----------
  // The same ranking as the background scorer (rank.ts), so ETO's count is the same wherever it is made.
  const profile: Profile = useMemo(() => toProfile(applied), [applied]);
  const blank = isBlank(applied);
  const sim = (vecs: Source<unknown>["vecs"]) => (vector && !blank ? similarities(vecs, vector) : null);

  const fedScored = useMemo(() => fed.state === "ready" && !blank
    ? scoreFederal(fed.data.records, profile, sim(fed.data.vecs)) : null, [fed, profile, vector]);
  const fdnSrc = fdn[st];
  // What's new since the last visit is about the data, not the profile, so it is worked out once per source.
  const fedFresh = useMemo(() => (fed.state === "ready" ? newSince("fed", fed.data.records.map((r) => r.id)) : null), [fed]);
  const fdnFresh = useMemo(() => (fdnSrc?.state === "ready" ? newSince(`fdn-${st}`, fdnSrc.data.records.map((r) => r.ein)) : null), [fdnSrc]);
  const flFresh = useMemo(() => (fl.state === "ready" ? newSince(st === "FL" ? "fl" : `fl-${st}`, fl.data.records.map((r) => r.id)) : null), [fl]);
  const fresh: Record<SourceKey, Fresh | null> = { fed: fedFresh, fdn: fdnFresh, fl: flFresh };
  // Inside ETO, New means a strong match ETO hasn't seen, shared by everyone who signs in; elsewhere it is this browser's.
  const mark = <T extends Entry>(list: T[] | null, f: Fresh | null) => (etoSeen ? markOrgNew(list, etoSeen) : markNew(list, f));
  const fedAll = useMemo(() => mark(fedScored ? federalEntries(fedScored, profile) : null, fedFresh), [fedScored, fedFresh, etoSeen]);
  const fdnAll = useMemo(() => mark(fdnSrc?.state === "ready" && !blank
    ? rankFoundations(fdnSrc.data.records, profile, st, cityList, sim(fdnSrc.data.vecs), fdnKinds, fdnPre)
    : null, fdnFresh), [fdnSrc, profile, vector, fdnKinds, fdnPre, fdnFresh, cityList, etoSeen]);
  const flAll = useMemo(() => mark(fl.state === "ready" && hasProgs && !blank
    ? rankFlorida(fl.data.records, profile, sim(fl.data.vecs), flEar, cityList) : null, flFresh),
  [fl, profile, vector, flEar, st, flFresh, cityList, etoSeen]);
  // Anything marked submitted on the shortlist stops showing in the results and their counts.
  const done = embedded ? NO_KEYS : shortlist.done;
  const fedOut = useMemo(() => dropSubmitted(fedAll, done), [fedAll, done]);
  const fdnOut = useMemo(() => dropSubmitted(fdnAll, done), [fdnAll, done]);
  const flOut = useMemo(() => dropSubmitted(flAll, done), [flAll, done]);
  // The profile's filters (what you ask for, which funders, timing, the hide list) apply on every tab.
  const fedP = useMemo(() => profileNarrow(fedOut.entries, applied, undefined, pipelineToHide), [fedOut, applied, pipelineToHide]);
  const fdnP = useMemo(() => profileNarrow(fdnOut.entries, applied, undefined, pipelineToHide), [fdnOut, applied, pipelineToHide]);
  const flP = useMemo(() => profileNarrow(flOut.entries, applied, undefined, pipelineToHide), [flOut, applied, pipelineToHide]);
  const fedEntries = fedP.entries, fdnEntries = fdnP.entries, flEntries = flP.entries;
  // Another state's lists, ranked for the same profile. Kept apart from the profile's own, which feed the headline
  // and ETO's count, and given no New marks.
  const vfdnSrc = fdn[vst];
  const vfl: Loaded<Source<FloridaRec>> = progs[vst] ?? { state: "loading" };
  const awayCities = cityList.length ? AWAY : cityList;
  const awayFdn = useMemo(() => {
    const out = dropSubmitted(away && vfdnSrc?.state === "ready" && !blank
      ? rankFoundations(vfdnSrc.data.records, profile, st, awayCities, sim(vfdnSrc.data.vecs), fdnKinds, fdnPre) : null, done);
    return { done: out.hidden, ...profileNarrow(out.entries, applied, undefined, pipelineToHide) };
  }, [away, vfdnSrc, profile, vector, fdnKinds, fdnPre, cityList, done, applied, pipelineToHide]);
  const awayFl = useMemo(() => {
    const out = dropSubmitted(away && vfl.state === "ready" && !blank
      ? rankFlorida(vfl.data.records, profile, sim(vfl.data.vecs), flEar, awayCities) : null, done);
    return { done: out.hidden, ...profileNarrow(out.entries, applied, undefined, pipelineToHide) };
  }, [away, progs[vst], profile, vector, flEar, cityList, done, applied, pipelineToHide]);
  const shownFdn = away ? awayFdn.entries : fdnEntries;
  const shownFl = away ? awayFl.entries : flEntries;
  const hiddenByProfile: Record<SourceKey, number> = { fed: fedP.hidden, fdn: away ? awayFdn.hidden : fdnP.hidden, fl: away ? awayFl.hidden : flP.hidden };
  const hiddenDone: Record<SourceKey, number> = { fed: fedOut.hidden, fdn: away ? awayFdn.done : fdnOut.hidden, fl: away ? awayFl.done : flOut.hidden };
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
  const vName = STATE_NAMES[vst] ?? vst;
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
    ? fed.data.records.map((r) => ({ id: String(r.id), close: closeDate(r.close_date, profile.today ?? new Date()) })) : null),
  [shortlist.items, fed, profile.today]);
  const dueSoon = useMemo(() => comingUp(shortlist.items, listed, new Date(), 7), [shortlist.items, listed]);
  const reminders = useMemo(() => reminderItems(shortlist.items, listed, new Date()), [shortlist.items, listed]);

  const lists: Partial<Record<SourceKey, Entry[] | null>> = {};
  if (applied.funder_types.includes("federal")) lists.fed = fedEntries;
  if (applied.funder_types.some((t) => !["federal", "florida"].includes(t))) lists.fdn = fdnEntries;
  if (hasProgs && applied.funder_types.includes("florida")) lists.fl = flEntries;
  // A preview brings its own counts; with the data here they come from the lists.
  const keys = shownSources(pv ? (Object.keys(pv.counts) as SourceKey[]) : (Object.keys(lists) as SourceKey[]), hasProgs);
  const count = (k: SourceKey, tier: string) => (lists[k] ?? []).filter((e) => e.tier === tier).length;
  const strong = Object.fromEntries(keys.map((k) => [k, pv ? pv.counts[k]!.strong : count(k, "Strong")])) as Record<SourceKey, number>;
  const possible = Object.fromEntries(keys.map((k) => [k, pv ? pv.counts[k]!.possible : count(k, "Possible")])) as Record<SourceKey, number>;
  const missing = (k: SourceKey) => Boolean(full && !full.files[k]);
  const ready = Boolean(pv) || (Boolean(full) && !checking && keys.every((k) => lists[k] !== null || missing(k) || (k === "fdn" && !meta?.states.includes(st))));

  // Most strong matches first; keep the order unless another source pulls ahead, so tabs don't shuffle under a reader.
  useEffect(() => {
    if (!ready) return;
    const ranked = [...keys].sort((a, b) => strong[b] - strong[a] || possible[b] - possible[a]);
    const same = order.length === keys.length && order.every((k) => keys.includes(k));
    if (!same || strong[ranked[0]] > strong[order[0]]) setOrder(ranked);
  }, [ready, JSON.stringify(strong), JSON.stringify(possible), keys.join()]);
  useEffect(() => { if (order.length && (!tab || (!order.includes(tab as SourceKey) && tab !== "shortlist"))) setTab(order[0]); }, [order]);

  const total = keys.reduce((s, k) => s + strong[k], 0);
  // The saved order can still name a source the new state doesn't have (Florida programs after a switch to
  // New York) until the effect above catches up, so keep only today's sources, in that order.
  const shownOrder = [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];
  const parts = shownOrder.map((k) => strong[k] || !possible[k]
    ? n(strong[k], HOME_NOUN[k][2], HOME_NOUN[k][1])
    : `no strong ${HOME_NOUN[k][1]} (${possible[k].toLocaleString("en-US")} possible)`);
  const listing = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];

  // ---------- profile actions ----------
  const pending = !sameForm(draft, applied);

  async function update(f: ProfileForm = draft, force = false) {
    if (!force && sameForm(f, applied)) { setStatus("Your matches are already up to date."); return; }
    const textChanged = queryText(f) !== queryText(applied);
    let v = vector;
    if (textChanged && (f.mission.trim() || f.keywords.trim())) {
      const ex = Object.values(examples ?? {}).find((e) => e.mission === f.mission && e.keywords === f.keywords);
      if (ex) v = ex.vector;
      else {
        setBusy("Reading your mission");
        try {
          v = await embedMission(queryText(f), ({ loaded, total }) => {
            if (total) setBusy(`Downloading the matching model, ${Math.round(loaded / 1e6)} of ${Math.round(total / 1e6)} MB. This happens once.`);
          });
          setModelFailed(false);
        } catch {
          v = null;
          setModelFailed(true);
        }
      }
    }
    setBusy("");
    setVector(v);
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
  const markProps = embedded
    ? { marked: pipelineKeys, onMark: sendToPipeline, action: markAction }
    : { marked: shortlist.keys, onMark: shortlist.toggle };

  // The answer to pressing the button, said where it was pressed, once the new scores exist.
  const statusText = status === "updated" ? `Updated: ${n(total, "strong match", "strong matches")}.` : status;
  useEffect(() => { if (status === "updated" && ready) setStatus(statusText); }, [ready, status]);
  // Inside ETO: once the matches for ETO's own saved profile are ready, tell ETO which are strong. ETO counts the
  // new ones for its sidebar and remembers them as seen. Matches for an unsaved edit are never sent.
  useEffect(() => {
    if (!parentOrigin || !etoSeen || !ready || busy || modelFailed || !vector) return;
    if (!etoProfile.current || !sameForm(applied, etoProfile.current)) return;
    const keys = strongKeys([fedAll, fdnAll, flAll]);
    const sig = `${st}|${keys.join(",")}`;
    if (sig === countedRef.current) return;
    countedRef.current = sig;
    post(parentOrigin, { type: "gm:matches", keys, counted_at: new Date().toISOString() });
  }, [parentOrigin, etoSeen, ready, busy, modelFailed, vector, applied, fedAll, fdnAll, flAll, st]);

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
    email, enabled: !embedded && !!email && paidFor === email, items: shortlist.items, replace: shortlist.replace,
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
  const synced = Boolean(sync.ws?.paid && sync.ws.on);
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

  const formProps = {
    draft, setDraft, examples: examples ?? {}, exampleKey, loadedLabel: loadedLabel(loadedFrom), onExample: chooseExample, onLoad: loadProfile, onUpdate: update,
    pending, busy, status: statusText, applied,
    parent: embedded ? { onSave: saveToParent, saving, result: saveResult } : undefined,
  };

  // ---------- render ----------
  // A picked state with programs gets their tab even when the profile's own state has none. Once open, the tab stays
  // while states are picked on it: taking it away would drop the focused State select.
  const addFl = Boolean(full) && !keys.includes("fl") && applied.funder_types.includes("florida")
    && (tab === "fl" || (away && Boolean(programsFile(meta, vst))));
  const tabKeys: SourceKey[] = addFl ? [...shownOrder, "fl"] : shownOrder;
  const awayList = (k: SourceKey) => (k === "fdn" ? shownFdn : shownFl);
  const viewCount = (k: SourceKey, tier: "Strong" | "Possible") => (away && k !== "fed"
    ? (awayList(k) ?? []).filter((e) => e.tier === tier).length : tier === "Strong" ? strong[k] : possible[k]);
  const counted = (k: SourceKey) => (away && k !== "fed" ? Boolean(awayList(k)) : Boolean(pv || lists[k]));
  useEffect(() => { if (tab && tab !== "shortlist" && order.length && !tabKeys.includes(tab as SourceKey)) setTab(order[0]); }, [tabKeys.join()]);
  const tabs: [string, string, number | null][] = [
    ...tabKeys.map((k): [string, string, number | null] => [k, NOUN[k][0], counted(k) ? viewCount(k, "Strong") + viewCount(k, "Possible") : null]),
    ...(embedded ? [] : [["shortlist", "Shortlist", shortlist.items.length] as [string, string, number | null]]),
  ];
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  function onTabKey(ev: KeyboardEvent, i: number) {
    const dir = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
    const to = ev.key === "Home" ? 0 : ev.key === "End" ? tabs.length - 1 : dir ? (i + dir + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    ev.preventDefault();
    setTab(tabs[to][0]);
    tabRefs.current[tabs[to][0]]?.focus();
  }

  return (
    <>
      <a class="skip-link" href="#results">Skip to results</a>
      <header class="band">
        <div class="band-inner">
          <div class="masthead">
            <p class="name">Grant Matcher</p>
            <div class="mast-links">
              {embedded ? null : (
                <a class="short-count" href="#results" onClick={() => setTab("shortlist")}>
                  <IconMark on={shortlist.items.length > 0} />Shortlist <span class="num">{shortlist.items.length}</span>
                </a>
              )}
              {email ? (
                <span class="account">
                  <span class="account-email">{email}</span>
                  {embedded ? null : isPaid(plan) || paidFor === email
                    ? <button type="button" class="band-btn" disabled={billBusy} onClick={() => void managePlan()}>Manage plan</button>
                    : <button type="button" class="band-btn" disabled={billBusy} onClick={() => void upgrade("pro")}>Upgrade</button>}
                  <button type="button" class="band-btn" onClick={() => void signOut()}>Sign out</button>
                </span>
              ) : (
                <button type="button" class="band-btn" onClick={() => setSignInOpen(true)}>Sign in</button>
              )}
            </div>
          </div>
          <h1 class="answer" aria-live="polite">
            {blank ? "Describe your work to see which grants fit."
              : gate.state === "error" ? gate.message
              : !ready ? "Ranking grants for this profile."
              : total ? <><strong>{n(total, "strong match", "strong matches")}</strong> for this profile: {listing}.</>
              : <><strong>No strong matches yet.</strong> {shownOrder.map((k) => n(possible[k], `possible ${HOME_NOUN[k][2]}`, `possible ${HOME_NOUN[k][1]}`)).join(", ")}. More specific key words usually help.</>}
          </h1>
          <p class="lede">Federal grants, private and community foundations{st === "FL" ? " and Florida state and county programs" : handState ? ` and ${stName} ${meta?.programs?.[st]?.mixed ? "" : "state "}programs entered by hand` : localOnly ? ` and some county and city programs in ${stName}` : hasProgs ? ` and ${grantsPhrase(st, stName)}` : ""}, ranked against your mission with the reasons spelled out.</p>
          <p class="notice">{NOTICE}</p>
        </div>
      </header>

      <div class="layout">
        <aside class="side" aria-label="Your organization">
          <div class="phone-bar">
            <button type="button" class="btn phone-toggle" aria-expanded={phoneOpen} aria-controls="profile-panel"
                    onClick={() => setPhoneOpen(!phoneOpen)}>
              Edit your organization
            </button>
          </div>
          <div id="profile-panel" ref={panelRef} class={`profile-panel${phoneOpen || blank ? " open" : ""}`}>
            {consultant ? (
              <ClientBar clients={sync.ws!.clients.length ? sync.ws!.clients : [{ id: "", label: "My organization" }]} current={sync.ws!.id}
                         onSwitch={sync.switchTo} onAdd={sync.add} onRename={sync.rename} onDelete={sync.remove} />
            ) : null}
            <ProfileFormView idp="p" {...formProps} />
          </div>
        </aside>

        <main id="results" tabIndex={-1} class="main">
          {embedded ? (
            <div class="toast-wrap" role="status">
              {sentNote?.ok ? <p class="toast">{sentNote.text}</p> : null}
            </div>
          ) : null}
          {embedded && sentNote && !sentNote.ok ? <p class="toast warn" role="alert">{sentNote.text}</p> : null}
          {embedded && etoNote ? <p class="note warn-note" role="status">{etoNote}</p> : null}
          {billNote ? <p class={`note${billNote.ok ? "" : " warn-note"}`} role={billNote.ok ? "status" : "alert"}>{billNote.text}</p> : null}
          {signInProblem ? <p class="note warn-note" role="alert">{signInProblem}</p> : null}
          {emailOffLink ? <EmailOff kind={emailOffLink.kind} token={emailOffLink.token} /> : null}
          {!embedded && email && paidFor === email ? <PlanNote email={email} /> : null}
          {!embedded && email && paidFor === email ? <WeeklyEmail email={email} form={applied} vector={vector} reminders={reminders}
            clients={consultant && sync.ws?.id ? { client: { id: sync.ws.id, label: sync.ws.clients.find((c) => c.id === sync.ws!.id)?.label ?? "This client" }, allReminders: allClientReminders } : null} /> : null}
          {!embedded && email && paidFor === email ? <SyncNote ws={sync.ws} turn={sync.turn} state={sync.state} /> : null}
          {!embedded && dueSoon.length && tab !== "shortlist" ? (
            <p class="note due-soon">
              <strong>{dueSoon.length === 1 ? "1 grant on your shortlist is" : `${dueSoon.length} grants on your shortlist are`} due within a week</strong>
              {dueSoon[0].days < 0 ? ", and one is past due" : ""}.{" "}
              <button type="button" class="link-btn" onClick={() => setTab("shortlist")}>Open your shortlist</button>
            </p>
          ) : null}
          {isExample ? (
            <p class="note"><strong>Example results</strong> for a sample organization,{" "}
              <i>{examples![exampleKey].label}</i>. Describe your own work under Your organization to see yours.</p>
          ) : null}
          {modelFailed ? (
            <p class="note warn-note" role="alert">The matching model could not load, so these results rank by your key words only. Check your connection and press Update matches to try again.</p>
          ) : null}

          {blank ? <BlankSteps /> : (
            <>
              {noCatalog ? <p class="note" id="no-catalog">{noCatalog}</p> : null}
              <div class="tabs" role="tablist" aria-label="Results by source">
                {tabs.map(([k, label, c], i) => (
                  <button type="button" role="tab" key={k} id={`tab-${k}`} aria-label={c !== null ? `${label}, ${c}` : label} aria-selected={tab === k} aria-controls={`panel-${k}`}
                          tabIndex={tab === k ? 0 : -1} ref={(el) => { tabRefs.current[k] = el; }}
                          onClick={() => setTab(k)} onKeyDown={(ev) => onTabKey(ev as KeyboardEvent, i)}>
                    <span><span class="tab-long">{label}</span><span class="tab-short" aria-hidden="true">{shortName(k, vName)}</span></span>{c !== null ? <span class="tab-count">{c.toLocaleString("en-US")}</span> : null}
                  </button>
                ))}
              </div>
              {tabs.map(([k]) => (
                <section role="tabpanel" id={`panel-${k}`} aria-labelledby={`tab-${k}`} hidden={tab !== k} key={k} class="panel">
                  {tab === k ? panel(k) : null}
                </section>
              ))}
            </>
          )}
          {/* Funders to ask, below the results and outside every tab: they are not grants and are never ranked. */}
          {!blank && meta?.funders?.states.includes(st) ? (
            <Funders key={st} state={st} stateName={stName} cities={applied.cities} counties={counties[st] ?? null} info={meta.funders} />
          ) : null}
          {blank ? null : (
            <details class="ready">
              <summary><h2>Getting ready to apply</h2></summary>
              <Checklist state={st} local={Boolean(meta?.programs?.[st]?.local)} />
            </details>
          )}
          <Footer coverage={!!meta?.coverage} funders={!!meta?.funders} />
        </main>
      </div>
      <SignIn open={signInOpen} onClose={() => setSignInOpen(false)} embedded={embedded} />
    </>
  );


  function panel(k: string) {
    if (k === "shortlist") return <ShortlistPanel list={shortlist} listed={listed} synced={synced} />;
    if (pv) return previewPanel(k as SourceKey);
    const unavailable = "This data isn't available right now. Try again in a few minutes.";
    if (k === "fed" && missing(k)) return <p class="note">{unavailable}</p>;
    if (k !== "fed" && full) {
      const source = k as SourceKey;
      const files = away ? elsewhere[vst] : full.files;
      if (files === null) return awayNote(source, `${vName} data couldn't be loaded. Try again in a few minutes.`);
      if (files && !files[source]) {
        return awayNote(source, (source === "fl" && noCatalogNote(meta, vst, vName))
          || (away ? `${vName} ${NOUN[source][1]} aren't available yet.` : unavailable));
      }
    }
    if (k === "fed") return federalPanel();
    if (k === "fdn") return foundationPanel();
    return floridaPanel();
  }

  /** The count line for one source. With filters on it counts what they leave, so it agrees with the list below. */
  function tally(k: SourceKey, caption: string, shown?: Entry[]) {
    const on = Boolean(shown) && isNarrowed(cur(k));
    const s = on ? shown!.filter((e) => e.tier === "Strong").length : viewCount(k, "Strong");
    const p = on ? shown!.filter((e) => e.tier === "Possible").length : viewCount(k, "Possible");
    return (
      <div class="tally">
        <h2>{s ? <strong>{s.toLocaleString("en-US")}</strong> : "0"} strong,{" "}
          <strong>{p.toLocaleString("en-US")}</strong> possible {NOUN[k][1]}{on ? " with your filters" : ""}</h2>
        <p class="quiet">{caption}</p>
        <div class="key">
          <span class="key-scale" aria-hidden="true">
            <span class="rule"><span class="mark m35" /><span class="mark m60" /></span>
            <span class="key-labels"><span style={{ left: "0%" }}>0</span><span style={{ left: "35%" }}>35</span><span style={{ left: "60%" }}>60</span><span style={{ left: "100%" }}>100</span></span>
          </span>
          <span>Strong is 60 or more out of 100; possible is 35 to 59.</span>
        </div>
      </div>
    );
  }

  function cur(k: SourceKey): Narrow {
    const not = k === "fl" ? flByCounty : k === "fdn" && fdnByCounty
      ? new Set([...fdnByCounty.outside, ...(nar.fdn.onRecord ? fdnByCounty.unrecorded : [])]) : undefined;
    return { ...nar[k], q, not };
  }

  function pickState(state: string) {
    setPlace({ state, county: "" });
    // Choices about the last state's list. Another state's list has no New marks or "your cities", so a box left
    // checked would disappear while still filtering.
    setNar((m) => ({ ...m, fl: { ...m.fl, agency: "", fresh: false }, fdn: { ...m.fdn, local: false, fresh: false, newHere: false } }));
  }

  /** A list that is loading, failed or isn't there. The filters keep their place above the words (the empty first
   *  slot stands for the count line), so the State select stays mounted and keeps focus. */
  function held(k: SourceKey, body: preact.ComponentChildren) {
    return (
      <>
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
        {where ? <p class="quiet">{k === "fdn"
          ? `Tax returns don't say which ${word} a foundation serves, so picking ${where} hides only company foundations limited to other places. To see only foundations with an address or a listed grant there, use that checkbox in the filters; the others may still give there.`
          : `${where} hides programs limited to other places. Statewide programs and ones that name no ${word} stay.`}</p> : null}
      </>
    );
  }

  function narrowed(k: SourceKey, entries: Entry[]): Entry[] {
    return narrow(entries, cur(k));
  }

  function setN(k: SourceKey, patch: Partial<Narrow>) {
    setNar({ ...nar, [k]: { ...nar[k], ...patch } });
  }

  /** The visible filters for one source: search, then the source's own choices, then what they hide. */
  function narrowBar(k: SourceKey, all: Entry[], shown: Entry[], noun: string, waiting = false) {
    const n = nar[k];
    const agencies = k === "fdn" ? [] : [...new Set(all.map((e) => e.agency).filter(Boolean) as string[])].sort();
    const on = !waiting && (isNarrowed(cur(k)) || (k !== "fed" && away)); // nothing to count while there is no list
    const id = (s: string) => `${k}-${s}`;
    // Every count here is of strong and possible matches, the same pool the tab and the line under the filters count.
    const pool = all.filter((e) => e.tier !== "Long shot");
    const count = (f: (e: Entry) => unknown) => pool.filter(f).length.toLocaleString("en-US");
    const newCount = pool.filter((e) => e.isNew).length;
    const since = etoSeen ? etoSeen.since : fresh[k]?.since;
    const onCount = Object.entries(n).filter(([key, v]) => key !== "q" && Boolean(v)).length + (away ? 1 : 0) + (county ? 1 : 0);
    const countyList = countyChoices(counties[vst]);
    const withRecord = fdnByCounty ? ` (${count((e) => !fdnByCounty.outside.has(e.key) && !fdnByCounty.unrecorded.has(e.key))})` : "";
    const check = (key: "apply" | "open" | "local" | "no501" | "cycle" | "corp" | "steady" | "firstTime" | "newHere" | "onRecord", label: string) => (
      <label class="check"><input type="checkbox" checked={Boolean(n[key])} onChange={(e) => setN(k, { [key]: (e.target as HTMLInputElement).checked })} /><span>{label}</span></label>
    );
    return (
      <div class={`narrow${filtersOpen ? " open" : ""}`}>
        <div class="narrow-row">
          <div class="field grow">
            <label for={id("q")}>Search these results</label>
            <input id={id("q")} type="search" value={q} placeholder="For example: after school, Hillsborough"
                   onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          </div>
          <button type="button" class="btn narrow-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
            {filtersOpen ? "Hide filters" : "Filters"}{onCount ? ` (${onCount} on)` : ""}
          </button>
          <div class="field place">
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
          {k !== "fl" ? (
            <div class="field">
              <label for={id("size")}>{k === "fed" ? "Award size" : "Typical grant"}</label>
              <select id={id("size")} value={n.size} onChange={(e) => setN(k, { size: (e.target as HTMLSelectElement).value })}>
                <option value="">Any size</option>
                {Object.entries(SIZE_BANDS).map(([v, [label]]) => <option value={v} key={v}>{label}</option>)}
              </select>
            </div>
          ) : null}
          {k === "fed" ? (
            <div class="field">
              <label for={id("before")}>Closes by</label>
              <input id={id("before")} type="date" value={n.before} onInput={(e) => setN(k, { before: (e.target as HTMLInputElement).value })} />
            </div>
          ) : null}
          {k === "fdn" ? (
            <div class="field">
              <label for={id("reach")}>Where it gives</label>
              <select id={id("reach")} value={n.reach} onChange={(e) => setN(k, { reach: (e.target as HTMLSelectElement).value as Narrow["reach"] })}>
                <option value="">Anywhere</option>
                <option value="state">Mostly in {STATE_NAMES[st] ?? st}</option>
                <option value="national">Nationally (5 or more states)</option>
              </select>
            </div>
          ) : null}
          {agencies.length > 1 ? (
            <div class="field">
              <label for={id("agency")}>Agency</label>
              <select id={id("agency")} value={n.agency} onChange={(e) => setN(k, { agency: (e.target as HTMLSelectElement).value })}>
                <option value="">Any agency</option>
                {agencies.map((a) => <option value={a} key={a}>{a}</option>)}
              </select>
            </div>
          ) : null}
        </div>
        {k === "fdn" ? (
          <div class="narrow-groups" role="group" aria-label="Show only foundations that">
            <fieldset class="narrow-group">
              <legend>Open to requests</legend>
              {check("apply", "Publish how to apply")}
              {check("open", "Haven't said no to unsolicited requests")}
              {pool.some((e) => e.cycle === "open" || e.cycle === "deadline")
                ? check("cycle", `Say online that applications are open or a deadline is ahead (${count((e) => e.cycle === "open" || e.cycle === "deadline")})`) : null}
              {applied.has_501c3 !== "Yes" ? check("no501", "Don't ask for 501(c)(3) proof") : null}
            </fieldset>
            {pool.some((e) => e.steady || e.firstTime || e.newHere) ? (
              <fieldset class="narrow-group">
                <legend>Giving history</legend>
                {pool.some((e) => e.steady) ? check("steady", `Gave every year for four years (${count((e) => e.steady)})`) : null}
                {pool.some((e) => e.firstTime) ? check("firstTime", `Often fund groups new to them (${count((e) => e.firstTime)})`) : null}
                {pool.some((e) => e.newHere) ? check("newHere", `Started giving in your cities in their latest year (${count((e) => e.newHere)})`) : null}
              </fieldset>
            ) : null}
            <fieldset class="narrow-group">
              <legend>Place and type</legend>
              {away ? null : check("local", "Based in or funding your cities")}
              {county ? check("onRecord", `Only with an address or listed grant in ${countyPhrase(vst, county)}${withRecord}`) : null}
              {pool.some((e) => e.corp) ? check("corp", `Company foundations (${count((e) => e.corp)})`) : null}
            </fieldset>
          </div>
        ) : null}
        {newCount && since ? (
          <div class="narrow-checks">
            <label class="check"><input type="checkbox" checked={n.fresh} onChange={(e) => setN(k, { fresh: (e.target as HTMLInputElement).checked })} />
              <span>Only new since {etoSeen ? "ETO last looked" : "your last visit"} on {fmtVisit(since)} ({newCount.toLocaleString("en-US")})</span></label>
          </div>
        ) : null}
        {placeNote(k)}
        {hiddenByProfile[k] ? (
          <p class="quiet">Your profile's filters hide {hiddenByProfile[k].toLocaleString("en-US")} {hiddenByProfile[k] === 1 ? NOUN[k][2] : NOUN[k][1]}.
            Change them under Your organization.</p>
        ) : null}
        {hiddenDone[k] ? (
          <p class="quiet">{hiddenDone[k] === 1 ? `1 ${NOUN[k][2]} you submitted is` : `${hiddenDone[k].toLocaleString("en-US")} ${NOUN[k][1]} you submitted are`} hidden here.{" "}
            <button type="button" class="link-btn" onClick={() => setTab("shortlist")}>Open your shortlist</button></p>
        ) : null}
        <p class="narrowed" role="status">
          {on ? <>Showing {shown.filter((e) => e.tier !== "Long shot").length.toLocaleString("en-US")} of {pool.length.toLocaleString("en-US")} strong and possible {noun}.{" "}
            <button type="button" class="link-btn" onClick={() => { setQ(""); setPlace(NO_PLACE); setNar({ ...nar, [k]: NO_NARROW }); }}>Clear filters</button></> : null}
        </p>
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
    const more = c.strong + c.possible - shown.length;
    const caption = shown.length ? `The top ${shown.length === 1 ? "match" : `${shown.length} matches`} for this profile.`
      : c.strong + c.possible && pv!.source ? `The top matches for this profile are on the ${NOUN[pv!.source][0]} tab.` : "";
    return (
      <>
        {tally(k, caption)}
        {shown.length ? <ResultList name={k} noun={NOUN[k][1]} entries={shown} preview {...markProps} /> : null}
        {more > 0 ? lockCard(k, more, shown.length > 0) : null}
      </>
    );
  }

  function lockCard(k: SourceKey, more: number, someShown: boolean) {
    const what = someShown ? n(more, `more ${NOUN[k][2]}`, `more ${NOUN[k][1]}`) : n(more, NOUN[k][2], NOUN[k][1]);
    return (
      <section class="lock" aria-labelledby={`lock-${k}`}>
        <div class="lock-rows" aria-hidden="true"><span /><span /><span /></div>
        <div class="lock-body">
          {pv!.reason === "visitor" ? (
            <>
              <h3 id={`lock-${k}`}>{what} {more === 1 ? "matches" : "match"} this profile</h3>
              <p>Make a free account to see the top 10 in each list. It's free, with no password: we email you a sign-in code.</p>
              <div class="lock-actions">
                <button type="button" class="btn primary" onClick={() => setSignInOpen(true)}>Make a free account</button>
                <button type="button" class="link-btn" onClick={() => setSignInOpen(true)}>I have an account</button>
              </div>
            </>
          ) : (
            <>
              <h3 id={`lock-${k}`}>{what} {more === 1 ? "matches" : "match"} this profile</h3>
              <p>Free accounts see the top 10 in each list. Pro shows every match, with the filters, the downloads and the deadline calendar, and emails you new strong matches each week.</p>
              <div class="lock-actions">
                <button type="button" class="btn primary" disabled={billBusy} onClick={() => void upgrade("pro")}>{billBusy ? "Opening checkout" : "Get Pro, $39 a month"}</button>
                <button type="button" class="link-btn" disabled={billBusy} onClick={() => void upgrade("pro", "year")}>Or $390 a year (2 months free)</button>
                <a class="link-btn" href={PLANS_URL} target="_blank" rel="noopener">Compare plans<span class="sr-only"> (opens in a new tab)</span></a>
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  function loading(what: string) {
    return <p class="loading" role="status">Loading {what}.</p>;
  }

  function federalPanel() {
    if (fed.state === "error") return <p class="error">The federal grant list could not be loaded right now. Try again in a few minutes.</p>;
    if (!fedEntries || fed.state !== "ready") return loading("federal grants");
    const updated = fed.data.fetchedAt ? fmtStamp(fed.data.fetchedAt) : "";
    const shown = narrowed("fed", fedEntries);
    const shownKeys = new Set(shown.map((e) => e.key));
    const picks = (fedScored ?? []).filter((s) => s.tier !== "Long shot" && shownKeys.has(`fed:${s.rec.id}`));
    return (
      <>
        {tally("fed", `${fed.data.records.length.toLocaleString("en-US")} open and forecasted federal opportunities that list nonprofits as eligible${updated ? `, updated ${updated}` : ""}.`
          + (strong.fed ? "" : " No strong federal matches is common for small direct-service groups: much federal money for local programs passes through state agencies first."), shown)}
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
              <li>Strong is 60 and up, possible is 35 to 59</li>
            </ul>
          </div>
        </details>
        <ResultList name="fed" noun="grants" entries={shown} narrowed={isNarrowed(cur("fed"))} {...markProps}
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

  function foundationPanel() {
    if (!meta?.states.includes(vst)) return awayNote("fdn", `Foundation data for ${vName} isn't available yet.${away ? "" : " Florida is covered today."}`);
    if (vfdnSrc?.state === "error") return awayNote("fdn", "The foundation list could not be loaded right now. Try again in a few minutes.");
    if (!shownFdn || vfdnSrc?.state !== "ready") return held("fdn", loading("foundations"));
    const recs = vfdnSrc.data.records;
    const kindCount = (k: string) => recs.filter((r) => (r.kind || "Private foundation") === k).length;
    const shown = narrowed("fdn", shownFdn);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fdn", `Scored from ${recs.length.toLocaleString("en-US")} grantmakers based in ${vst} or giving there, using their latest IRS returns. Most funders back groups they already know, so start with an introduction.`, shown)}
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
              <li>Points off when its typical grant is large for your budget, when it says it doesn't take unsolicited requests, or when it mostly gives scholarships</li>
              <li>Scores stop at 100. Strong is 60 and up, possible is 35 to 59</li>
              <li>Data comes from the foundation's own tax return, usually one to two years old</li>
            </ul>
          </div>
        </details>
        <ResultList name="fdn" noun="foundations" entries={shown} narrowed={isNarrowed(cur("fdn"))} {...markProps}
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
        {!blank ? <ProspectSection prospects={prospects} busy={prospectsBusy} on={showProspects} onToggle={setShowProspects} stateName={STATE_NAMES[st] ?? st} /> : null}
      </>
    );
  }

  /** Another state's open calls (grantmatch/california.py): each has its own dates, match and payment terms. A state
   *  with no catalog shows only its hand-kept county and city programs. */
  function callsPanel() {
    if (vfl.state === "error") return awayNote("fl", `${vName} program data could not be loaded right now. Try again in a few minutes.`);
    if (!shownFl || vfl.state !== "ready") return held("fl", loading(`${vName} programs`));
    const all = vfl.data.records;
    const info = meta?.programs?.[vst];
    const updated = vfl.data.fetchedAt ? fmtStamp(vfl.data.fetchedAt) : "";
    const shown = narrowed("fl", shownFl);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fl", vLocalOnly ? localTally(vName, all.length, Boolean(info?.local)) : callsTally(vst, vName, all, info, updated), shown)}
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
        <ResultList name="fl" noun="programs" entries={shown} narrowed={isNarrowed(cur("fl"))} {...markProps}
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
    if (!shownFl || vfl.state !== "ready") return held("fl", loading("Florida programs"));
    const all = vfl.data.records;
    const stateAll = all.filter((r) => !r.level);
    const open = stateAll.filter((r) => r.nonprofit_eligible && !r.earmark).length;
    const county = all.length - stateAll.length;
    const shown = narrowed("fl", shownFl);
    const picks = shown.filter((e) => e.tier !== "Long shot");
    return (
      <>
        {tally("fl", `${open.toLocaleString("en-US")} of ${stateAll.length.toLocaleString("en-US")} Florida state programs (fiscal year ${vfl.data.fiscalYear}) are open to nonprofits${county ? `, plus ${county} program${county === 1 ? "" : "s"} with their own application windows (state agency calls, county and city grants, and community foundation cycles)` : ""}. Catalog programs are not open calls: check each agency's site for the next window.${meta?.florida_paused ? pausedNote("Florida", meta.florida_paused, vfl.data.fetchedAt ? fmtStamp(vfl.data.fetchedAt) : "", "program") : ""}`, shown)}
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
              <li>Strong is 60 and up, possible is 35 to 59</li>
            </ul>
          </div>
        </details>
        <ResultList name="fl" noun="programs" entries={shown} narrowed={isNarrowed(cur("fl"))} {...markProps}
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

function BlankSteps() {
  return (
    <div class="note blank">
      <p><strong>Tell us about your work to see matches.</strong></p>
      <ol>
        <li>Describe your mission and programs under Your organization.</li>
        <li>Add a few key words a matching grant would use.</li>
        <li>Set your state and, if you like, your cities or counties.</li>
      </ol>
      <p>Then press Update matches. The first search downloads the matching model (about 67 MB) once; after that it reads your mission right here in your browser. Your profile is then sent to Grant Matcher's search server to rank the grants, and isn't saved there.</p>
    </div>
  );
}

function Checklist({ state, local }: { state: string; local: boolean }) {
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
      {local ? (
        <>
          <h3>For county and city programs</h3>
          <ul>
            <li>These are entered by hand from each program's own page, with the date they were checked. They are a partial list, not every county or city. Confirm the dates, rules and service area there before you apply.</li>
            <li>Many take one round a year. A card marked "Between rounds" has no window open or announced; its Deadlines line says what the page gave.</li>
          </ul>
        </>
      ) : null}
      {state === "FL" ? <h3>For Florida state programs</h3> : null}
      {state === "FL" ? <ul>
        <li>The state pays grants and contracts to registered vendors. Register at <a href="https://www.myfloridamarketplace.com" target="_blank" rel="noopener">MyFloridaMarketPlace</a> and keep a Florida Substitute W-9 on file with the Department of Financial Services.</li>
        <li>Each agency posts its own application windows. Use the agency link on each program to find the next one.</li>
        <li>County programs are entered by hand from each county's own page, with the date they were checked. Confirm the dates and rules there before you apply.</li>
      </ul> : null}
    </div>
  );
}

function Footer({ coverage, funders }: { coverage: boolean; funders: boolean }) {
  return (
    <footer class="footer">
      {coverage ? <CoverageNote /> : null}
      <p>{NOTICE}</p>
      <p>Federal data from the Grants.gov API, refreshed twice a day. Foundation data from IRS Form 990-PF and Form 990 Schedule I e-file returns. Florida data from the Department of Financial Services Catalog of State Financial Assistance, and state agency calls, county and city programs and community foundation grant cycles entered by hand from each program's own page, with the date each was checked. A weekly job rereads the pages it may read and flags changes for a person; the rest are left to be checked by hand. California data from the California Grants Portal, published by the California State Library. Illinois data from the Catalog of State Financial Assistance's list of open funding notices, kept by the Governor's Office of Management and Budget. Iowa data from the posted funding opportunities on IowaGrants.gov. Ohio data from the Ohio Grants Partnership's list of current funding opportunities. West Virginia data from the state's list of available grants on grants.wv.gov. New Jersey data from the Department of the Treasury's list of state grant opportunities. New York data from the Statewide Financial System's public search for grant opportunities. District of Columbia data from the District Grants Clearinghouse on DC.gov, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0<span class="sr-only"> (opens in a new tab)</span></a> and reformatted. Minnesota data from the Department of Health's and the Office of Justice Programs' grant pages only. Arkansas data from the Arkansas Arts Council's art grants page only. Maryland data from the State Grants table on the Department of Commerce's nonprofit page only, a short list. Wyoming data from the Wyoming Arts Council's grant pages only. Montana data from the Montana Arts Council's grant pages only. Missouri data from the Department of Natural Resources' grant notices, the Arts Council's grant pages and ServMO's grant page only, reformatted. Kentucky data from the Kentucky Arts Council's grant pages only. County, city, community foundation and other programs outside Florida, and some statewide ones, are entered by hand from each program's own page; these lists are partial.</p>
      {funders ? <p>Local funders to ask come from HUD's formula allocations and the Census Bureau's Government Units listing, both U.S. government data. They are governments that get HUD money, not open grant calls.</p> : null}
      <p>Scores are a starting point for your own review, not a guarantee of eligibility. Your profile is sent to Grant Matcher's search server to rank the grants and isn't saved there. Your shortlist stays in this browser, unless you have Pro and save your profile and shortlist to your account.</p>
      <p>Source code: <a href="https://github.com/RendellRich/grant-matcher">github.com/RendellRich/grant-matcher</a></p>
    </footer>
  );
}
