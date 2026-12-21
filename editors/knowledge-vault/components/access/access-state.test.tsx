import { expect, it, vi } from "vitest";
import { mountHook, update } from "../../../shared/test/mount-hook.js";
import { useIsVaultAdmin } from "./use-is-admin.js";
import { seedEns, useEnsName } from "./use-ens.js";

const check = vi.hoisted(() => vi.fn());
vi.mock("./use-auth-api.js", () => ({ canManageDocument: check, documentAccess: vi.fn() }));

it("clears the admin and ENS display on deselection and ignores answers after leaving", async () => {
  seedEns("one", "one.eth");
  seedEns("two", "two.eth");
  const pending = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => pending.promise);
  const admin = Promise.withResolvers<unknown>();
  check.mockResolvedValue({ data: { canManage: true } });
  const view = await mountHook((id: string | undefined) => ({
    admin: useIsVaultAdmin(id), name: useEnsName(id),
  }), "one");
  expect(view.current()).toEqual({ admin: true, name: "one.eth" });
  check.mockReturnValue(admin.promise);
  await view.render("pending");
  await view.render(undefined);
  expect(view.current()).toEqual({ admin: null, name: null });
  await update(() => {
    admin.resolve({ data: { canManage: true } });
    pending.resolve(Response.json({ name: "late.eth" }));
  });
  expect(view.current()).toEqual({ admin: null, name: null });
  check.mockResolvedValue({ data: { canManage: false } });
  await view.render("two");
  expect(view.current()).toEqual({ admin: false, name: "two.eth" });
});
