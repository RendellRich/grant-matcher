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
| Canonical tag | Added by `web/vite.config.ts` only in the Cloudflare build (`vite build --mode cf`, from `npm run build:cf`); the GitHub Pages build has none |
| Deploy | `.github/workflows/deploy-site.yml`: extra steps in the build job, off until the settings below exist |

With `VITE_MODEL_ORIGIN` set, neither jsDelivr nor Hugging Face is contacted, and there is no Hugging Face fallback: if the
model host is down, the model fails to load. The runtime files in the bucket must match the installed `onnxruntime-web`, so
re-stage and re-upload whenever `@huggingface/transformers` is updated (the deploy check fails if they do not match).

## Settings Ren adds (nothing is created by the repo)

- Repository secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Repository variables: `CF_PAGES_PROJECT` (the Pages project name, for example `grant-matcher`; its production branch must be `main`), `GM_MODEL_ORIGIN` (`https://models.solutionsbyrich.com`).
- Bucket CORS: allow GET and HEAD from `https://grantmatcher.solutionsbyrich.com`. The GitHub Pages copy keeps its own model, so it needs no entry. After any CORS change, purge the cache for `models.solutionsbyrich.com`.
- Bucket files: `Cache-Control: public, max-age=604800` is enough; browsers keep the model in Cache Storage after the first visit anyway.

## Order

1. Merge the PR (Ren's call). The functions accept the new address; GitHub Pages is still the fallback origin everywhere. The email functions keep linking to github.io by default, so merging changes nothing in emails.
2. Ren creates the bucket, uploads `web/model-bucket/`, sets CORS, adds the secrets and variables. The next deploy then pushes to the Pages project. Check it at its `pages.dev` address first.
3. Ren attaches `grantmatcher.solutionsbyrich.com` to the project, then tests (keyboard, sign-in, Google, billing cancel path, ETO embed).
4. Switch: set the Supabase function secret `SITE_URL=https://grantmatcher.solutionsbyrich.com/` (Ren's click; the two email functions, `weekly-email` and `deadline-reminders`, read it, so no code deploy is needed). Put the new origin first in each `ORIGINS` default and in `ROOT_SITE_ORIGINS` order (billing `siteFor` falls back to the first entry), set the Supabase Site URL, update the pricing page links (`docs/pricing-page-update.md`), update ETO.
5. After about 30 days (the overlap-end cleanup commit also flips the `SITE` code default in `weekly-email` and `deadline-reminders` to the new address, so the secret is no longer needed): replace the GitHub Pages app with `docs/hosting-move-github-stub.html` (renamed `index.html`; keep the Pages site so old email links work). Then remove the old origin from the lists, the `rendellrich.github.io` cases from `web/test/billing.test.ts`, `eto-signin.test.ts`, `search-fn.test.ts` and `posting-hardening.test.ts`, the `curl` fallback in `deploy-site.yml`, and the old redirect URL in Supabase.

## Rollback (before step 5)

The old origin is still served and still allowed. Put it back first in the `ORIGINS` defaults, restore the Supabase Site URL, restore the pricing page links, revert the PR. Nothing is deleted. To stop pushing to Cloudflare without reverting, clear `CF_PAGES_PROJECT`.

## Billed Actions minutes

Added to the existing `build` job, no new job: about 15 to 40 seconds for the second build, 10 to 30 for the model host check, 20 to 40 for wrangler. The job already runs 7 to 12 minutes, billed per job rounded up, so the usual change is 0 to 1 billed minute a run. The repository is public, so standard runners are not billed today.

## robots.txt and sitemap.xml on github.io

The GitHub Pages build also contains `robots.txt` and `sitemap.xml`, at `rendellrich.github.io/grant-matcher/robots.txt` and `/sitemap.xml`. That is harmless: crawlers read robots.txt only from the root of a host (`rendellrich.github.io/robots.txt`, which is Ren's portfolio and not this repo), so they ignore the copy under `/grant-matcher/`, and the sitemap there is never listed anywhere. The sitemap lists only the new address, and nothing submits or links to the copy under `/grant-matcher/`. This is how crawlers are documented to behave (robots.txt at the host root only); I did not test it against a live crawler. `_headers` is ignored by GitHub Pages.
