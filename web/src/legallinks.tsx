// Terms and Privacy as real 44px links: on the sign-in dialog (they open in a new tab, so a half-finished sign-in is not
// lost) and in the footer (same tab, like the posting rules).
export const LegalLinks = ({ newTab = false }: { newTab?: boolean }) => (
  <p class="legal-links">
    <a class="legal-link" href="#/terms" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>Terms{newTab ? <span class="sr-only"> (opens in a new tab)</span> : null}</a>
    <span aria-hidden="true">·</span>
    <a class="legal-link" href="#/privacy" {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>Privacy{newTab ? <span class="sr-only"> (opens in a new tab)</span> : null}</a>
  </p>
);
