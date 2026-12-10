# The private export on Cloudflare R2

## Why

Supabase's Free plan includes 5 GB of cached egress a month. The November 2026 cycle used 6.04 GB (121%), and
Supabase gave a grace period to January 8, 2027, after which the Fair Use Policy applies and requests can be answered
with 402.

Nearly all of it was the functions reading the export from the Supabase bucket `data`. In the 24 hours before
December 10, 2026, the search function's workers started about 22 times, and each start read Florida's full set again
(federal, Florida and Florida's foundations: about 14 MB, `.json.gz` and `.f16`), plus `meta.json` about 300 times.
That is about 310 MB a day against an allowance of about 165 MB a day. The weekly email and the deadline reminders
read the same files. Visitors' page loads were not the cause.

R2 charges nothing for reads out, and its free tier covers 10 GB stored, 1 million writes and 10 million reads a month.
The export is about 320 MB, about 460 files, uploaded twice a day.

## How it works

- `web/src/server/blobstore.ts` is the one place the functions read the export from. With the four R2 secrets set
  (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) it reads the private R2 bucket; without
  them it reads the Supabase bucket exactly as before. search, weekly-email and deadline-reminders all use it.
- Every R2 request is a presigned URL (AWS Signature Version 4, query form) signed with Web Crypto. A Pro account's
  15-minute links are the same kind of URL, so a Pro search downloads from R2 too.
- The deploy workflow uploads the export to R2 (`python -m grantmatch.server_data upload-r2 export`) right after it
  uploads to Supabase, meta.json last, when the four settings are set in GitHub. The Supabase upload stays, so
  switching back is only a matter of removing the function secrets.
- The bucket stays private: no public access, no custom domain. Only presigned URLs read it.

## Setup, in this order

The functions must not get the R2 secrets until the export is in R2, or every search fails.

1. **Create the bucket.** Cloudflare, R2, Create bucket: `grant-matcher-data`, location Automatic, Standard storage.
   Leave public access off.
2. **Allow the page to read Pro links.** The bucket's Settings, CORS policy:

   ```json
   [
     {
       "AllowedOrigins": ["https://grantmatcher.solutionsbyrich.com", "https://rendellrich.github.io", "http://localhost:5173", "http://localhost:4173"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
3. **Make two API tokens** (R2, Manage API tokens, Create Account API token), each for `grant-matcher-data` only:
   - `grant-matcher-data-write`, Object Read & Write, for GitHub.
   - `grant-matcher-data-read`, Object Read only, for the Supabase functions.

   Cloudflare shows each Secret Access Key once. Copy the Access Key ID and the Secret Access Key of each straight
   into the places below. Don't keep them anywhere else.
4. **GitHub** (Settings, Secrets and variables, Actions):
   - Variables: `R2_ACCOUNT_ID` (the Cloudflare account ID) and `R2_BUCKET` = `grant-matcher-data`.
   - Secrets: `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` from the write token.
5. **Fill the bucket.** Run Deploy site from the Actions tab (or wait for the next refresh). Check that its "Upload the
   data to the private R2 bucket" step says it uploaded the files, and that the bucket lists `meta.json`.
6. **Point the functions at R2.** Supabase, Edge Functions, Secrets: add `R2_ACCOUNT_ID`, `R2_BUCKET` and the read
   token's `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. New workers pick them up; no redeploy is needed.
7. **Check.** Run a search on the site as a visitor and as a Pro account. In Supabase's logs, `storage/v1/object/authenticated/data`
   reads should stop. Cached egress on the Usage page should flatten within a day.

**To switch back:** delete the four function secrets in Supabase. The Supabase bucket is still uploaded on every deploy.

**Later:** once R2 has served for a full billing cycle, the Supabase upload can be dropped, which also frees about
0.4 GB of Supabase storage.
