import { render } from "preact";
import { useEffect } from "preact/hooks";
import "./fonts.css";
import "./styles.css";
import { App } from "./app";
import { TopBar } from "./topbar";
import { CorrectPage } from "./correct";
import { reducedMotion } from "./live";
import { PlansPage } from "./plansview";
import { PrivacyPage, TermsPage } from "./policypages";
import { PostGrantPage, RemovalPage, RulesPage, titleFor, usePage } from "./post";

// Motion is opt-in: the page is complete and still without it, and nothing waits on it (live.tsx).
if (!reducedMotion()) document.documentElement.classList.add("motion");

// The matcher stays mounted (hidden) under the funder pages, so a visitor keeps their profile and results.
function Root() {
  const page = usePage();
  useEffect(() => { document.title = titleFor(page); }, [page]);
  return (
    <>
      <div hidden={Boolean(page)}><App /></div>
      {page ? <TopBar /> : null}
      {page === "post-grant" ? <PostGrantPage /> : page === "posting-rules" ? <RulesPage /> : page === "remove-posting" ? <RemovalPage /> : page === "plans" ? <PlansPage /> : page === "privacy" ? <PrivacyPage /> : page === "terms" ? <TermsPage /> : page === "correct" ? <CorrectPage /> : null}
    </>
  );
}

render(<Root />, document.getElementById("app")!);
// The static landing text in index.html is for readers without scripts. The app takes over from here, so drop it (one H1 in the live page).
document.getElementById("gm-static")?.remove();
