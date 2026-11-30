import { render } from "preact";
import "./fonts.css";
import "./styles.css";
import { App } from "./app";
import { reducedMotion } from "./live";

// Motion is opt-in: the page is complete and still without it, and nothing waits on it (live.tsx).
if (!reducedMotion()) document.documentElement.classList.add("motion");

render(<App />, document.getElementById("app")!);
