# Draft wording for the hosting move (not applied)

For Ren to approve. Nothing here has been put into `docs/policies/privacy.md` or `docs/data-inventory.md`. Line numbers
are for origin/main at 9c7c681 (after #110).

## The live site has a privacy disclosure gap today (separate from the move)

Today's site sends requests to Hugging Face on a visitor's first search, and the current privacy text does not describe
them. The text says Hugging Face serves the model "if the copy on our site is missing". That is not what happens.

What I reproduced (December 5, 2026, real Chromium, the built site served from localhost only, the model copy present on
that server, no network blocking; production runs the same code, but I did not test the live address): on the first search, transformers.js sends three one-byte range requests (`Range:
bytes=0-0`) to `huggingface.co`, for `tokenizer_config.json`, `tokenizer.json` and `onnx/model_fp16.onnx`, to learn file
sizes. Hugging Face answers with redirects (to `huggingface.co/api/resolve-cache/...` and, for the model file, to the
Hugging Face CDN host `us.aws.cdn.hf.co`, path `/xet-bridge-us/...`), and the browser follows them, so both hosts see the
visitor's network address. The model itself and the tokenizer still come from our site. The cause is in
transformers.js: when the local model path is an absolute URL it skips its local existence check and asks the "remote
host". The CDN host name comes from Hugging Face's redirect, not from our code or transformers.js, so it can change.
The browser also fetches the runtime from `cdn.jsdelivr.net`, which the text already names.

**Recommended: fix it at its source in its own small PR now, and reword after.** The fix is two lines in
`web/src/embed-worker.ts`: set `env.remoteHost` and `env.remotePathTemplate` to the site's own address, as the new
`VITE_MODEL_ORIGIN` path already does (`web/src/modelhost.ts`). It needs only the code, not new legal text, it removes
the third-party request, and it closes the gap between what the page says and what it does. Once it ships, the current
sentence about Hugging Face is closer to true, and the wording below for the old address can be simplified. It is not in
the hosting move PR, which leaves the old behaviour as it was.

Alternative: leave the code and reword only (the "while both addresses serve the app" text below). That is accurate but
keeps the third-party request.

## `docs/policies/privacy.md` line 48 ("Who handles data for us")

Current:

> - **GitHub Pages:** hosts the website. GitHub's server logs include your network address and browser details.

Proposed, once the new address is live:

> - **Cloudflare:** hosts the website and the matching model files, at grantmatcher.solutionsbyrich.com and models.solutionsbyrich.com. Cloudflare's server logs include your network address and browser details.
> - **GitHub Pages:** serves only a short notice at the old address that sends you to the new one. GitHub's server logs include your network address and browser details.

While both addresses serve the app, keep the current GitHub Pages line and add the Cloudflare line above it.

## `docs/policies/privacy.md` line 51, the matching model sentence

Current (inside the longer paragraph):

> To run the matching model, your browser downloads supporting code from jsDelivr, and the model itself from Hugging Face if the copy on our site is missing. Both see your network address.

Proposed while both addresses serve the app (accurate for the GitHub Pages copy):

> To run the matching model, your browser downloads supporting code from jsDelivr, and asks Hugging Face for the size of the model's files; the model itself comes from our site unless that copy is missing. Both see your network address.

Proposed after the old address stops serving the app:

> To run the matching model, your browser downloads the model and the code that runs it from our model address, models.solutionsbyrich.com, which Cloudflare hosts. Cloudflare sees your network address when it does.

## `docs/data-inventory.md` line 40 (Processors table)

Current row:

> | GitHub Pages | Hosts the site and its public files | Each visitor's network address and browser details in GitHub's server logs |

Proposed rows:

> | Cloudflare (Pages and R2) | Hosts the site and its public files at grantmatcher.solutionsbyrich.com, and the matching model and its runtime at models.solutionsbyrich.com | Each visitor's network address and browser details in Cloudflare's server logs |
> | GitHub Pages | Serves a notice that sends the old address to the new one (until then, also hosts the old copy of the site) | Each visitor's network address and browser details in GitHub's server logs |

## `docs/data-inventory.md` line 47 (jsDelivr and Hugging Face)

Current:

> Also reached from the browser, without account data, though each sees the visitor's network address: jsDelivr (`cdn.jsdelivr.net`) serves the code that runs the matching model, and Hugging Face serves the model only if the copy beside the site is missing. Links to funders, Grants.gov and ProPublica open their own sites.

Proposed while both addresses serve the app:

> Also reached from the browser by the old GitHub Pages copy, without account data, though each sees the visitor's network address: jsDelivr (`cdn.jsdelivr.net`) serves the code that runs the matching model, and Hugging Face is asked for the size of the model's files on the first search (the model itself comes from the site). The new copy reaches neither: it loads the model and that code from models.solutionsbyrich.com. Links to funders, Grants.gov and ProPublica open their own sites.

Proposed after the old copy is gone:

> Also reached from the browser, without account data: the model host, models.solutionsbyrich.com (Cloudflare R2), which serves the matching model and the code that runs it and sees the visitor's network address. Neither jsDelivr nor Hugging Face is contacted. Links to funders, Grants.gov and ProPublica open their own sites.

## `docs/data-inventory.md` line 64 (clearing browser data)

Current:

> To clear it: sign out, then use the browser's "clear site data" for rendellrich.github.io. That removes all of the above, including the cached model.

Proposed:

> To clear it: sign out, then use the browser's "clear site data" for grantmatcher.solutionsbyrich.com (and for rendellrich.github.io if you used the old address). That removes all of the above, including the cached model.

Also line 58 to 64 (browser data table): the cache holds the model and runtime for the new address separately, so a visitor who used both addresses downloads the model twice.

## Not changed

`docs/policies/terms.md` names only the email address, so no change. The live Privacy page on solutionsbyrich.com already
names GitHub Pages, Cloudflare, Hugging Face and jsDelivr; once the old copy is gone, Hugging Face and jsDelivr can come
off it for this app. That page is Ren's and was not edited.
