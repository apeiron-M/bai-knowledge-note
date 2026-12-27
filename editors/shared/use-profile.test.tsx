import { expect, it, vi } from "vitest";
import type { HexAddress } from "./identity.js";
import { useProfile } from "./renown-profile.js";
import { mountHook } from "./test/mount-hook.js";

vi.mock("@powerhousedao/reactor-browser", () => ({
  useRenown: () => ({ baseUrl: "https://renown.example" }),
}));

const ANN: HexAddress = `0x${"a".repeat(40)}`;
const BOB: HexAddress = `0x${"b".repeat(40)}`;

it("never shows one person's name on another's address", async () => {
  vi.stubGlobal("fetch", (_url: string, init: { body: string }) => {
    const name = init.body.includes(ANN) ? "Ann" : "Bob";
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ profile: { name } }) });
  });
  const view = await mountHook((address: HexAddress) => useProfile(address), ANN);
  await vi.waitFor(() => expect(view.current()?.name).toBe("Ann"));
  const before = view.commits.length;
  await view.render(BOB);
  await vi.waitFor(() => expect(view.current()?.name).toBe("Bob"));
  const names = view.commits.slice(before).map((profile) => profile?.name);
  expect(names[0]).toBeUndefined();
  expect(names).not.toContain("Ann");
});
