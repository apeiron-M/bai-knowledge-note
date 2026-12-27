import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadIdentity, loadProfile } from "./renown-profile.js";

vi.mock("@powerhousedao/reactor-browser", () => ({ useRenown: () => undefined }));

const RENOWN = "https://renown.example/";
const profile = { name: "Ann", avatarUrl: "https://p/a" };
const fetchMock = vi.fn();
const answer = (body: unknown) => ({ ok: true, json: () => Promise.resolve(body) });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadProfile", () => {
  it("asks Renown once per person, whatever the casing", async () => {
    fetchMock.mockResolvedValue(answer({ profile }));
    expect(await loadProfile(RENOWN, "0xAAA1")).toEqual(profile);
    expect(await loadProfile(RENOWN, "0xaaa1")).toEqual(profile);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://renown.example/api/profile",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ ethAddress: "0xAAA1" }) }),
    );
  });

  it("has no profile when Renown has none or cannot be reached, and asks again", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false });
    expect(await loadProfile(RENOWN, "0xbbb2")).toBeUndefined();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await loadProfile(RENOWN, "0xbbb2")).toBeUndefined();
    fetchMock.mockResolvedValueOnce(answer({ profile }));
    expect(await loadProfile(RENOWN, "0xbbb2")).toEqual(profile);
  });
});

describe("loadIdentity", () => {
  const ens = { name: "cy.eth", avatar: "https://ens/cy" };
  const asked = () => fetchMock.mock.calls.map(([url]) => new URL(url as string).host);

  it("asks ENS for a person Renown has no profile for, once", async () => {
    fetchMock.mockResolvedValueOnce(answer({ profile: null })).mockResolvedValueOnce(answer(ens));
    const expected = { name: "cy.eth", avatarUrl: "https://ens/cy" };
    expect(await loadIdentity(RENOWN, "0xccc3")).toEqual(expected);
    expect(await loadIdentity(RENOWN, "0xCCC3")).toEqual(expected);
    expect(asked()).toEqual(["renown.example", "api.ensideas.com"]);
  });

  it("does not ask ENS for a person with a profile, nor when Renown cannot be reached", async () => {
    fetchMock.mockResolvedValueOnce(answer({ profile }));
    expect(await loadIdentity(RENOWN, "0xddd4")).toEqual(profile);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await loadIdentity(RENOWN, "0xeee5")).toBeUndefined();
    expect(asked()).toEqual(["renown.example", "renown.example"]);
  });

  it("asks ENS again after a failed lookup, not after an answer without a name", async () => {
    fetchMock.mockResolvedValueOnce(answer({ profile: null })).mockResolvedValueOnce({ ok: false });
    expect(await loadIdentity(RENOWN, "0xfff6")).toBeUndefined();
    fetchMock.mockResolvedValueOnce(answer({ name: null, avatar: null }));
    const nameless = { name: null, avatarUrl: null };
    expect(await loadIdentity(RENOWN, "0xfff6")).toEqual(nameless);
    expect(await loadIdentity(RENOWN, "0xfff6")).toEqual(nameless);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
