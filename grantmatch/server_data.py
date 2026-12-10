"""Get the exported data ready for the private bucket the search function reads, and upload it.

The page no longer ships the grant data. The deploy workflow exports it, keeps the small public files for
the site (meta, examples, coverage, changes, counties, the local funder directory, the facts-only stubs), and puts everything in the
Supabase bucket "data".
Signed-in accounts get short-lived links to the files there; visitors get a preview the search function
ranks itself, and for that it reads a slim copy of each state's foundations: every sample grant keeps the
city, state and purpose the score uses, but only the first eight, which the page shows, keep the rest (and a later
grant to a nameable organization keeps its name and amount, for a free account's one sample card).
The slim copy is smaller than the full file, which helps keep a function worker under its memory limit. California has
not been measured since the later names were kept.

Run:
  python -m grantmatch.server_data slim export/           # write the .slim.json.gz copies
  python -m grantmatch.server_data public export/ web/public/data   # copy the public files for the site
  python -m grantmatch.server_data upload export/         # needs GM_INGEST_URL and GM_INGEST_TOKEN
  python -m grantmatch.server_data upload-r2 export/      # needs R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY

The same files go to a private Cloudflare R2 bucket too when its four settings are set: the functions read R2 once
their own R2 secrets are set, so reads stop counting against Supabase's egress (docs/r2-data.md).
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import hashlib
import hmac
import json
import os
import re
import shutil
import sys
from pathlib import Path

from urllib.parse import quote

import requests

SHOWN = 8  # sample grants the page shows for a foundation (web/src/entries.ts)
SCORED = ("city", "state", "purpose", "_city_title")
# What a free account's one funder-to-approach sample reads of a later grant to an organization that may be named
# ("o", grantmatch/peerorgs.py): web/src/prospectproof.ts proofFor and peersFor. "p" marks a grant to a person.
NAMED = ("to", "_to", "amount", "o", "ein")
# foundation-states.json is not here: it goes to the bucket (UPLOAD) for the email guard and is not put on the public site.
PUBLIC = re.compile(r"^(meta|examples|coverage|changes)\.json$|^(counties|countymap|funders|nc)-[A-Z]{2}\.json$")
UPLOAD = re.compile(r"^[A-Za-z0-9][A-Za-z0-9-]*(\.slim)?\.(json|json\.gz|f16)$")


def slim_record(r: dict) -> dict:
    samples = r.get("sample_grants") or []
    out = dict(r)
    out["sample_grants"] = samples[:SHOWN] + [
        {k: g.get(k) for k in SCORED + (NAMED if g.get("o") == 1 else ("p",)) if k in g}
        for g in samples[SHOWN:] if isinstance(g, dict)
    ]
    return out


def write_slim(folder: Path) -> list[Path]:
    made = []
    for path in sorted(folder.glob("foundations-*.json.gz")):
        if path.name.endswith(".slim.json.gz"):
            continue
        payload = json.loads(gzip.decompress(path.read_bytes()))
        payload["records"] = [slim_record(r) for r in payload["records"]]
        # Says the later grants kept what a sample card reads. The search function claims no free sample without it.
        payload["proof"] = 1
        target = path.with_name(path.name.replace(".json.gz", ".slim.json.gz"))
        target.write_bytes(gzip.compress(json.dumps(payload, separators=(",", ":")).encode("utf-8"), mtime=0))
        made.append(target)
    return made


def copy_public(folder: Path, site: Path) -> list[str]:
    site.mkdir(parents=True, exist_ok=True)
    names = sorted(p.name for p in folder.iterdir() if PUBLIC.match(p.name))
    for name in names:
        shutil.copy2(folder / name, site / name)
    return names


def upload(folder: Path, url: str, token: str, session: requests.Session | None = None) -> int:
    """Asks the ingest function for one upload link per file, then uploads each, meta.json last. Returns how many went up."""
    http = session or requests.Session()
    # meta.json goes last: it lists every file with its record count (the email guard reads it), so an upload that stops
    # halfway leaves the last complete meta, never a new one that points at files that are not there yet.
    names = _names_meta_last(folder)
    sent = 0
    for i in range(0, len(names), 100):
        batch = names[i:i + 100]
        res = http.post(url, json={"names": batch}, headers={"x-ingest-token": token}, timeout=60)
        res.raise_for_status()
        links = res.json()["links"]
        for name in batch:
            up = http.put(links[name], data=(folder / name).read_bytes(),
                          headers={"Content-Type": "application/octet-stream", "x-upsert": "true"}, timeout=300)
            if not up.ok:
                raise RuntimeError(f"{name}: upload failed ({up.status_code})")
            sent += 1
    return sent


def _names_meta_last(folder: Path) -> list[str]:
    names = sorted(p.name for p in folder.iterdir() if p.is_file() and UPLOAD.match(p.name))
    if "meta.json" in names:
        names.remove("meta.json")
        names.append("meta.json")
    return names


def _enc(s: str) -> str:
    return quote(s, safe="-_.~")


def presign(method: str, host: str, path: str, access_key: str, secret_key: str, *, region: str = "auto",
            service: str = "s3", now: dt.datetime | None = None, expires: int = 900, query: dict[str, str] | None = None) -> str:
    """A presigned URL (AWS Signature Version 4, query form; only host signed; UNSIGNED-PAYLOAD). Matches
    web/src/server/blobstore.ts presign, which the functions use to read the same bucket."""
    when = (now or dt.datetime.now(dt.timezone.utc)).astimezone(dt.timezone.utc)
    amz_date = when.strftime("%Y%m%dT%H%M%SZ")
    day = amz_date[:8]
    scope = f"{day}/{region}/{service}/aws4_request"
    params = dict(query or {})
    params.update({
        "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
        "X-Amz-Credential": f"{access_key}/{scope}",
        "X-Amz-Date": amz_date,
        "X-Amz-Expires": str(expires),
        "X-Amz-SignedHeaders": "host",
    })
    canonical_query = "&".join(f"{k}={v}" for k, v in sorted((_enc(k), _enc(v)) for k, v in params.items()))
    canonical_path = "/".join(_enc(seg) for seg in path.split("/"))
    request = "\n".join([method, canonical_path, canonical_query, f"host:{host}\n", "host", "UNSIGNED-PAYLOAD"])
    to_sign = "\n".join(["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(request.encode()).hexdigest()])
    key = ("AWS4" + secret_key).encode()
    for part in (day, region, service, "aws4_request"):
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, to_sign.encode(), hashlib.sha256).hexdigest()
    return f"https://{host}{canonical_path}?{canonical_query}&X-Amz-Signature={signature}"


R2_SETTINGS = ("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")


def upload_r2(folder: Path, account: str, bucket: str, access_key: str, secret_key: str,
              session: requests.Session | None = None) -> int:
    """Puts every data file in the private R2 bucket with a presigned PUT each, meta.json last (as upload does)."""
    http = session or requests.Session()
    host = f"{account}.r2.cloudflarestorage.com"
    sent = 0
    for name in _names_meta_last(folder):
        url = presign("PUT", host, f"/{bucket}/{name}", access_key, secret_key, expires=900)
        up = http.put(url, data=(folder / name).read_bytes(), headers={"Content-Type": "application/octet-stream"}, timeout=300)
        if not up.ok:
            raise RuntimeError(f"{name}: R2 upload failed ({up.status_code})")
        sent += 1
    return sent


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("action", choices=["slim", "public", "upload", "upload-r2"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("site", type=Path, nargs="?")
    args = ap.parse_args()
    if args.action == "slim":
        made = write_slim(args.folder)
        print(f"Wrote {len(made)} slim foundation files")
    elif args.action == "public":
        if not args.site:
            ap.error("public needs the site's data folder")
        print(f"Copied {len(copy_public(args.folder, args.site))} public files")
    elif args.action == "upload-r2":
        values = [os.environ.get(k, "").strip() for k in R2_SETTINGS]
        if not all(values):
            print("The R2 settings aren't all set, so nothing was uploaded to R2.", file=sys.stderr)
            sys.exit(1)
        print(f"Uploaded {upload_r2(args.folder, *values)} files to R2")
    else:
        url, token = os.environ.get("GM_INGEST_URL", ""), os.environ.get("GM_INGEST_TOKEN", "")
        if not url or not token:
            print("GM_INGEST_URL or GM_INGEST_TOKEN isn't set, so nothing was uploaded.", file=sys.stderr)
            sys.exit(1)
        print(f"Uploaded {upload(args.folder, url, token)} files")


if __name__ == "__main__":
    main()
