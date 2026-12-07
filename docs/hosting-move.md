# Moving the site to Cloudflare Pages

From `https://rendellrich.github.io/grant-matcher/` to `https://grantmatcher.solutionsbyrich.com/`, with the model and
ONNX runtime files on `https://models.solutionsbyrich.com/` (a public R2 bucket). The full plan and the reasons are in
Chief-of-Staff `review/gm-hosting-move/plan.md`; this page is the short runbook for the repo side.

## How the pieces fit

| Piece | Where it is set |
| --- | --- |
| Site at the root of the new address | `BASE=/` in the Cloudflare build (`web/vite.config.ts` reads `BASE`; the GitHub Pages copy keeps `/grant-matcher/`) |
| Model and runtime on the model host | `VITE_MODEL_ORIGIN` at build time (`web/src/modelhost.ts`). Unset, nothing changes: model beside the site, runtime from jsDelivr |
| Keeping them out of the Pages upload | `npm run build:cf` (builds to `web/dist-cf`, drops `models/` and the bundled `.wasm`, fails over 25 MiB per file or 20,000 files) |
| What goes in the bucket | `npm run model`, then `npm run stage-model-bucket`; upload the contents of `web/model-bucket/` (folders `models/` and `ort/`) |
| Check the bucket | `node scripts/check-model-origin.mjs https://models.solutionsbyrich.com https://grantmatcher.solutionsbyrich.com` (the deploy runs it) |
| Robots, sitemap, cache headers | `web/public/robots.txt`, `sitemap.xml`, `_headers` |
| Canonical tag | In `web/index.html`, so both builds carry it: the GitHub Pages copy also points search engines at `https://grantmatcher.solutionsbyrich.com/` |
| Deploy | `.github/workflows/deploy-site.yml`: extra steps in the build job, off until the settings below exist |

The default build (no `VITE_MODEL_ORIGIN`) reads the model from the site as a path and never contacts Hugging Face (#112); only
the runtime comes from jsDelivr. With `VITE_MODEL_ORIGIN` set, neither jsDelivr nor Hugging Face is contacted, and "remote"
lookups go to the model host itself, so there is no fallback: if the model host is down, the model fails to load. The runtime files in the bucket must match the installed `onnxruntime-web`, so
re-stage and re-upload whenever `@huggingface/transformers` is updated (the deploy check fails if they do not match).

## Settings Ren adds (nothing is created by the repo)

- Repository secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Repository variables: `CF_PAGES_PROJECT` (the Pages project name, for example `grant-matcher`; its production branch must be `main`), `GM_MODEL_ORIGIN` (`https://models.solutionsbyrich.com`).
- Bucket CORS: allow GET and HEAD from `https://grantmatcher.solutionsbyrich.com`. The GitHub Pages copy keeps its own model, so it needs no entry. After any CORS change, purge the cache for `models.solutionsbyrich.com`.
- Bucket files: `Cache-Control: public, max-age=604800` is enough; browsers keep the model in Cache Storage after the first visit anyway.

## Order

1. Merge the PR (Ren's call). The functions accept the new address; GitHub Pages is still the fallback origin everywhere. The email functions keep linking to github.io by default, so merging changes nothing in emails.
2. Ren creates the bucket, uploads `web/model-bucket/`, sets CORS, adds the secrets and variables. The next deploy then pushes to the Pages project. Check it at its `pages.dev` address first, knowing what that check can and cannot show:
   - **Recommended: look at `pages.dev` only for what it can show, and do the full test on the custom domain.** It can show: the page renders, the hash routes (`#/terms`, `#/privacy`, `#/plans`) open, `robots.txt` and `sitemap.xml` are served, the response headers from `_headers` are there (long cache on `/assets/*`, no-cache on `/`), and the canonical tag is in the page. It cannot show: model loading, search or sign-in. These are the browser-facing calls, and they fail at `pages.dev` by design: the bucket CORS allows only `https://grantmatcher.solutionsbyrich.com`, and the `search`, `billing`, `eto-signin` and `post-grant` functions allow only the origins in their `ORIGINS` lists, none of which is a `*.pages.dev` address. (The two email functions answer CORS with `*`, but the page does not call them, so they do not matter for this check.) The full test (search, sign-in, Google, billing cancel path, ETO embed) happens on the custom domain once it is attached in step 3. That is safe because the domain is attached only after this first deploy has rendered at `pages.dev`, and the old address stays live throughout. No CORS change and no new origin.
   - Alternative: temporarily add the project's `pages.dev` address to the bucket CORS (and purge the `models.solutionsbyrich.com` cache), so the model loads there. Search and sign-in would still fail unless the same address is also added to every function's allowed origins, so this buys little. Remove the entry afterwards.
3. Ren attaches `grantmatcher.solutionsbyrich.com` to the project, then tests (keyboard, sign-in, Google, billing cancel path, ETO embed).
4. Switch, Ren's settings: set the Supabase Site URL to the new address (keep the github.io redirect URL), update the pricing page links (`docs/pricing-page-update.md`), update ETO. No `SITE_URL` function secret is needed: step 5 puts the new address in the code.
5. Switch, the code (the step 5 PR, December 2026). Instead of a `SITE_URL` secret, the `SITE` default in `weekly-email` and `deadline-reminders` is now `https://grantmatcher.solutionsbyrich.com/`, so new emails link to the root of the new address (`?weekly-off=`, `?monthly-off=` and `?reminders-off=` work there as on github.io, since the page reads them from the query string wherever it is served). The new origin is first in each `ORIGINS` default (`billing`, `eto-signin`, `post-grant`, `search`); github.io stays in every list, so old email links and ETO's embed keep working. What the order changes: a request with no origin or an unknown one gets the new address back as its CORS origin, and billing `siteFor` sends Stripe's return links for such a request to `https://grantmatcher.solutionsbyrich.com/`. The canonical tag is in both builds. `deploy-site.yml` gives `--previous` twice, the new address first and github.io second, and `load_freshest` (`grantmatch/changes.py`) uses the copy with the latest `updated_at` that reads (a tie goes to the first), so a failed Cloudflare push or a page instead of the file at the new address can't reset the history ETO's CRM reads; only when neither reads is the run a baseline, as before. The new host is already serving and was verified on December 7, 2026 (the hosting-move test plan kept outside this repo: deploy, custom domain, search, sign-in and the billing cancel path; not step 4 below). Before the merge, check the Supabase secrets: a `SITE_URL` or `ALLOWED_ORIGINS` secret, if one is set, overrides these defaults. Merging deploys five of the changed functions automatically (`search`, `billing`, `post-grant`, `weekly-email` and `deadline-reminders`, through `deploy-functions.yml`); `eto-signin` is not in that workflow and needs a manual deploy.
6. Redirect when ready, not on a date (Ren, December 7, 2026). Do it only when all three are true: (a) ETO frames the new address and `eto-signin` is deployed with the new origin; (b) Google shows the new address indexed as canonical; (c) the redirect keeps the full path and query string, tested first, so `?weekly-off=`, `?reminders-off=` and app links in sent emails keep working. Then replace the GitHub Pages app with `docs/hosting-move-github-stub.html` (renamed `index.html`; keep the Pages site so old email links work). Then remove the old origin from the lists and the second `--previous`, the `rendellrich.github.io` cases from `web/test/billing.test.ts`, `eto-signin.test.ts`, `search-fn.test.ts` and `posting-hardening.test.ts`, and the old redirect URL in Supabase.

## Rollback (before step 6)

The old origin is still served and still allowed. Put it back first in the `ORIGINS` defaults and as the `SITE` default in the two email functions (or set `SITE_URL` to it), restore the Supabase Site URL, restore the pricing page links, revert the PR. Nothing is deleted. To stop pushing to Cloudflare without reverting, clear `CF_PAGES_PROJECT`.

## Wrangler version

The push step runs an exact version (`wrangler@4.171.0`, the current 4.x release when this was written) because that step holds the Cloudflare token. Bump it deliberately: check `npm view wrangler version`, change the number in `deploy-site.yml`, and watch the next deploy.

## Billed Actions minutes

Added to the existing `build` job, no new job: about 15 to 40 seconds for the second build, 10 to 30 for the model host check, 20 to 40 for wrangler. The job already runs 7 to 12 minutes, billed per job rounded up, so the usual change is 0 to 1 billed minute a run. The repository is public, so standard runners are not billed today.

## robots.txt and sitemap.xml on github.io

The GitHub Pages build also contains `robots.txt` and `sitemap.xml`, at `rendellrich.github.io/grant-matcher/robots.txt` and `/sitemap.xml`. That is harmless: crawlers read robots.txt only from the root of a host (`rendellrich.github.io/robots.txt`, which is Ren's portfolio and not this repo), so they ignore the copy under `/grant-matcher/`, and the sitemap there is never listed anywhere. The sitemap lists only the new address, and nothing submits or links to the copy under `/grant-matcher/`. This is how crawlers are documented to behave (robots.txt at the host root only); I did not test it against a live crawler. `_headers` is ignored by GitHub Pages.
