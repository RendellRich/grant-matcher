# Draft wording for the hosting move (not applied)

For Ren to approve. Nothing here has been put into `docs/policies/privacy.md` or `docs/data-inventory.md`. Line numbers
are for origin/main at 9c7c681 (after #110).

## What changed after this was first written: Hugging Face is no longer contacted (#112)

Until #112 (merged to main as e0d257a), the site sent one-byte range requests (`Range: bytes=0-0`) to `huggingface.co`
and the Hugging Face CDN host on a visitor's first search, even though the model came from our site. I reproduced that on
December 5, 2026 (real Chromium, the built site served from localhost only): requests for `tokenizer_config.json`,
`tokenizer.json` and `onnx/model_fp16.onnx`, redirected to `huggingface.co/api/resolve-cache/...` and `us.aws.cdn.hf.co`
(the CDN host comes from Hugging Face's redirect, so it can change). The current privacy text did not describe that.

#112 fixed it at the source: the page now hands the worker a path instead of a full URL, and the default build sets
`env.allowRemoteModels = false`, so the model is read from the site and a missing models folder fails instead of
downloading. Only the jsDelivr request for the runtime remains. I did not re-test the live address after #112 shipped; the
merged branch was re-run locally (see the PR notes).

So the current privacy sentence ("the model itself from Hugging Face if the copy on our site is missing") is now false in
the other direction: Hugging Face is not used at all, even as a fallback. **Recommended: remove Hugging Face from the
privacy text and the data inventory with the wording below**, once #112 is live. Alternative: leave the text as it is, which
over-discloses but is not harmful; I do not recommend it, because the page should say what it does.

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

Proposed while both addresses serve the app (accurate for the GitHub Pages copy after #112):

> To run the matching model, your browser downloads supporting code from jsDelivr, which sees your network address. The model itself comes from our own site.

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

> Also reached from the browser by the old GitHub Pages copy, without account data, though it sees the visitor's network address: jsDelivr (`cdn.jsdelivr.net`) serves the code that runs the matching model (the model itself comes from the site, and Hugging Face is not contacted). The new copy reaches neither: it loads the model and that code from models.solutionsbyrich.com. Links to funders, Grants.gov and ProPublica open their own sites.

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
names GitHub Pages, Cloudflare, Hugging Face and jsDelivr; for this app Hugging Face can come off it once #112 is live, and
jsDelivr once the old copy is gone. That page is Ren's and was not edited.
