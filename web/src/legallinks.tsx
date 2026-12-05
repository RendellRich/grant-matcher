// Plans and prices, Terms and Privacy as real 44px links: on the sign-in dialog (they open in a new tab, so a
// half-finished sign-in is not lost) and in the footer (same tab, like the posting rules). The payment step already shows
// the price, so it takes Terms and Privacy only.
export const LegalLinks = ({ newTab = false, plans = true }: { newTab?: boolean; plans?: boolean }) => (
  <p class="legal-links">
    {plans ? <a class="legal-link" href="#/plans" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>Plans and prices{newTab ? <span class="sr-only"> (opens in a new tab)</span> : null}</a> : null}
    {plans ? <span aria-hidden="true">·</span> : null}
    <a class="legal-link" href="#/terms" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>Terms{newTab ? <span class="sr-only"> (opens in a new tab)</span> : null}</a>
    <span aria-hidden="true">·</span>
    <a class="legal-link" href="#/privacy" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>Privacy{newTab ? <span class="sr-only"> (opens in a new tab)</span> : null}</a>
  </p>
);
