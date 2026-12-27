import { describe, it, expect } from "vitest";
import {
  identityAvatar,
  identityLabel,
  isHexAddress,
  shortAddress,
  viaLabel,
} from "./identity.js";

const ADDR = "0xadbA7C2F82139031D7564D18aC22D09B12A0BcA4";

describe("identity helpers", () => {
  it("recognises only 20-byte hex addresses", () => {
    expect(isHexAddress(ADDR)).toBe(true);
    expect(isHexAddress(ADDR.toLowerCase())).toBe(true);
    expect(isHexAddress("0x123")).toBe(false);
    expect(isHexAddress("zDnaecHH…A6dD")).toBe(false);
    expect(isHexAddress(null)).toBe(false);
  });

  it("shortens addresses the way the vault always has", () => {
    expect(shortAddress(ADDR)).toBe("0xadbA…BcA4");
    expect(shortAddress("0xabc")).toBe("0xabc");
  });

  it("prefers the Renown name, then the username, then the address", () => {
    expect(identityLabel(ADDR, { name: "Liberuum", username: "other" })).toBe("Liberuum");
    expect(identityLabel(ADDR, { username: "other" })).toBe("other");
    expect(identityLabel(ADDR, { name: "  " })).toBe("0xadbA…BcA4");
    expect(identityLabel(ADDR, undefined)).toBe("0xadbA…BcA4");
    expect(identityLabel(null, { username: "x" })).toBeNull();
  });

  it("prefers the picture renown.id shows", () => {
    expect(identityAvatar({ avatarUrl: "a", userImage: "u" })).toBe("a");
    expect(identityAvatar({ userImage: "u" })).toBe("u");
    expect(identityAvatar({ userImage: null })).toBeNull();
    expect(identityAvatar(null)).toBeNull();
  });

  it("describes the signing app and key together", () => {
    const short = (k: string) => k.slice(0, 4);
    expect(viaLabel("switchboard", "zDna…", short)).toBe("switchboard · zDna");
    expect(viaLabel("switchboard", null, short)).toBe("switchboard");
    expect(viaLabel(null, "zDnaX", short)).toBe("zDna");
    expect(viaLabel(null, null, short)).toBeNull();
  });
});
