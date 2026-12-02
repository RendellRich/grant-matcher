// The Privacy and Terms pages (#/privacy, #/terms), drawn from docs/policies/privacy.md and terms.md. The matcher stays
// mounted underneath, like the posting rules. A marked blank such as [CONTACT EMAIL] is shown in a box until Ren fills it in.
import { useEffect, useRef } from "preact/hooks";
import privacy from "../../docs/policies/privacy.md?raw";
import terms from "../../docs/policies/terms.md?raw";
import { parsePolicy, type Block, type Inline } from "./policy";
import { Back } from "./post";

export const PRIVACY_BLOCKS = parsePolicy(privacy);
export const TERMS_BLOCKS = parsePolicy(terms);

const Parts = ({ parts }: { parts: Inline[] }) => (
  <>{parts.map((p, i) => p.t === "bold" ? <strong key={i}>{p.text}</strong> : p.t === "blank" ? <mark class="placeholder" key={i}>{p.text}</mark> : p.text)}</>
);

function Policy({ id, title, blocks }: { id: string; title: string; blocks: Block[] }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => h1.current?.focus(), []);
  return (
    <main class="post-page policy-page" aria-labelledby={`${id}-h`}>
      <Back />
      <h1 id={`${id}-h`} tabIndex={-1} ref={h1}>{title}</h1>
      {blocks.map((b, i) => b.t === "h2" ? <h2 key={i}>{b.text}</h2>
        : b.t === "p" ? <p key={i}><Parts parts={b.parts} /></p>
        : <ul class="rules" key={i}>{b.items.map((it, j) => <li key={j}><Parts parts={it} /></li>)}</ul>)}
    </main>
  );
}

export const PrivacyPage = () => <Policy id="privacy" title="Privacy" blocks={PRIVACY_BLOCKS} />;
export const TermsPage = () => <Policy id="terms" title="Terms" blocks={TERMS_BLOCKS} />;
