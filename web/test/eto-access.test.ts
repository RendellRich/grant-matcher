// The page's side of ETO's handoff (access.ts etoSignIn): it asks the function, and signs in with the one-time
// token only when the page isn't already signed in as that email.
import { afterEach, describe, expect, it, vi } from "vitest";
import { etoSignIn, SUPABASE_KEY, SUPABASE_URL, supabase } from "../src/access";

const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const signedInAs = (email: string | null) =>
  vi.spyOn(supabase!.auth, "getSession").mockResolvedValue({ data: { session: email ? { user: { email } } : null }, error: null } as never);
const otp = (error: unknown = null) => vi.spyOn(supabase!.auth, "verifyOtp").mockResolvedValue({ data: {}, error } as never);

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("etoSignIn", () => {
  it("posts the assertion to the function with the publishable key, then signs in with the token hash", async () => {
    const fetchMock = reply(200, { email: "ren@example.org", token_hash: "hash-1" });
    vi.stubGlobal("fetch", fetchMock);
    signedInAs(null);
    const verify = otp();
    expect(await etoSignIn("a.b.c")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${SUPABASE_URL}/functions/v1/eto-signin`);
    expect(url).not.toContain("a.b.c");
    expect(new Headers(init.headers).get("authorization")).toBe(`Bearer ${SUPABASE_KEY}`);
    expect(JSON.parse(String(init.body))).toEqual({ assertion: "a.b.c" });
    expect(verify).toHaveBeenCalledWith({ token_hash: "hash-1", type: "magiclink" });
  });
  it("switches to ETO's email when the page is signed in as someone else", async () => {
    vi.stubGlobal("fetch", reply(200, { email: "ren@example.org", token_hash: "hash-1" }));
    signedInAs("other@example.org");
    const verify = otp();
    expect(await etoSignIn("a.b.c")).toBe(true);
    expect(verify).toHaveBeenCalledOnce();
  });
  it("keeps the session when it is already ETO's email, and still says yes so the search runs again", async () => {
    vi.stubGlobal("fetch", reply(200, { email: "Ren@Example.org", token_hash: "hash-1" }));
    signedInAs("ren@example.org");
    const verify = otp();
    expect(await etoSignIn("a.b.c")).toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });
  it("gives up quietly when the function refuses, answers oddly, or the token doesn't work", async () => {
    signedInAs(null);
    const verify = otp();
    vi.stubGlobal("fetch", reply(401, { error: "Not signed in." }));
    expect(await etoSignIn("a.b.c")).toBe(false);
    vi.stubGlobal("fetch", reply(200, { email: "ren@example.org" }));
    expect(await etoSignIn("a.b.c")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await etoSignIn("a.b.c")).toBe(false);
    expect(verify).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", reply(200, { email: "ren@example.org", token_hash: "used" }));
    otp({ message: "expired" });
    expect(await etoSignIn("a.b.c")).toBe(false);
  });
});
