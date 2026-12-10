// Where the private export is read from (src/server/blobstore.ts): the Supabase bucket or a private R2 bucket.
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseListing, presign, r2Store, storeFromEnv, supabaseStore, uriEncode } from "../src/server/blobstore";

afterEach(() => { vi.unstubAllGlobals(); });

describe("presign", () => {
  it("matches AWS's published presigned URL example", async () => {
    // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html, "An example".
    const url = await presign({
      method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/test.txt", query: {},
      accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      region: "us-east-1", service: "s3", now: new Date("2013-05-24T00:00:00Z"), expires: 86400,
    });
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
      "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z" +
      "&X-Amz-Expires=86400&X-Amz-SignedHeaders=host" +
      "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });
  it("encodes the way SigV4 wants", () => {
    expect(uriEncode("a b!*'()~._-")).toBe("a%20b%21%2A%27%28%29~._-");
  });
  it("sorts extra query parameters in with the signing ones", async () => {
    const url = await presign({
      method: "GET", host: "acct.r2.cloudflarestorage.com", path: "/data", query: { "list-type": "2", "continuation-token": "a/b=" },
      accessKeyId: "k", secretAccessKey: "s", region: "auto", service: "s3", now: new Date("2026-12-10T06:00:00.123Z"), expires: 300,
    });
    const q = new URL(url).search.slice(1).split("&").map((p) => p.split("=")[0]);
    expect(q.slice(0, -1)).toEqual([...q.slice(0, -1)].sort());
    expect(q).toContain("continuation-token");
    expect(url).toContain("continuation-token=a%2Fb%3D");
    expect(url).toContain("X-Amz-Date=20261210T060000Z");
    expect(q.at(-1)).toBe("X-Amz-Signature");
  });
});

describe("parseListing", () => {
  it("reads keys, ETags without quotes, and the next page", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><IsTruncated>true</IsTruncated>
      <Contents><Key>meta.json</Key><ETag>&quot;abc&quot;</ETag><Size>10</Size></Contents>
      <Contents><Key>a&amp;b.f16</Key><ETag>"def"</ETag></Contents>
      <NextContinuationToken>tok/1=</NextContinuationToken></ListBucketResult>`;
    const page = parseListing(xml);
    expect([...page.tags]).toEqual([["meta.json", "abc"], ["a&b.f16", "def"]]);
    expect(page.next).toBe("tok/1=");
  });
  it("has no next page when not truncated", () => {
    expect(parseListing("<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>").next).toBeNull();
  });
});

const R2 = { accountId: "acct", bucket: "gm-data", accessKeyId: "key", secretAccessKey: "secret" };

describe("r2Store", () => {
  it("lists every page, reads a file and signs links on the R2 endpoint", async () => {
    const seen: URL[] = [];
    vi.stubGlobal("fetch", (input: string) => {
      const url = new URL(input);
      seen.push(url);
      if (url.pathname === "/gm-data" && !url.searchParams.has("continuation-token")) {
        return Promise.resolve(new Response(`<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>meta.json</Key><ETag>"1"</ETag></Contents><NextContinuationToken>p2</NextContinuationToken></ListBucketResult>`));
      }
      if (url.pathname === "/gm-data") {
        return Promise.resolve(new Response(`<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>federal.f16</Key><ETag>"2"</ETag></Contents></ListBucketResult>`));
      }
      if (url.pathname === "/gm-data/meta.json") return Promise.resolve(new Response("{}"));
      return Promise.resolve(new Response("", { status: 404 }));
    });
    const store = r2Store(R2, () => new Date("2026-12-10T06:00:00Z"));
    expect(store.kind).toBe("r2");
    expect([...(await store.list())]).toEqual([["meta.json", "1"], ["federal.f16", "2"]]);
    expect(seen.every((u) => u.host === "acct.r2.cloudflarestorage.com" && u.searchParams.has("X-Amz-Signature"))).toBe(true);
    expect(seen[1].searchParams.get("continuation-token")).toBe("p2");
    expect((await store.get("meta.json")).status).toBe(200);
    expect((await store.get("missing.json")).status).toBe(404);
    const links = await store.sign(["federal.f16"], 900);
    const link = new URL(links.get("federal.f16")!);
    expect(link.pathname).toBe("/gm-data/federal.f16");
    expect(link.searchParams.get("X-Amz-Expires")).toBe("900");
  });
  it("throws when the listing fails", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("", { status: 403 })));
    await expect(r2Store(R2).list()).rejects.toThrow("list 403");
  });
});

describe("storeFromEnv", () => {
  const env = (vars: Record<string, string>) => (k: string) => vars[k];
  const all = { R2_ACCOUNT_ID: "acct", R2_BUCKET: "gm-data", R2_ACCESS_KEY_ID: "key", R2_SECRET_ACCESS_KEY: "secret" };
  it("uses R2 only when all four secrets are set", () => {
    expect(storeFromEnv(env(all), "https://x", "s").kind).toBe("r2");
    expect(storeFromEnv(env({ ...all, R2_SECRET_ACCESS_KEY: " " }), "https://x", "s").kind).toBe("supabase");
    expect(storeFromEnv(env({}), "https://x", "s").kind).toBe("supabase");
  });
});

describe("supabaseStore", () => {
  it("signs nothing without a call when there are no names", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await supabaseStore("https://x", "s").sign([], 60)).size).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });
  it("lists files, untagged ones too, but not folders", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify([
      { name: "meta.json", id: "1", metadata: { eTag: '"a"' } }, { name: "old.json" }, { name: "folder", id: null, metadata: null },
    ]))));
    expect([...(await supabaseStore("https://x", "s").list())]).toEqual([["meta.json", '"a"'], ["old.json", ""]]);
  });
});
