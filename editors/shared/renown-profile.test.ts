import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadProfile } from "./renown-profile.js";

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
