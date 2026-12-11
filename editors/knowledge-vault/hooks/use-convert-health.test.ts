import { describe, expect, it } from "vitest";
import { VaultApiFailure } from "../lib/vault-api.js";
import { convertProblem, type ConvertHealth } from "./use-convert-health.js";

const health = (over: Partial<ConvertHealth>): ConvertHealth => ({
  configured: true,
  ok: true,
  ready: true,
  backend: "docling.rs",
  formats: ["pdf"],
  missing: [],
  ...over,
});

describe("convertProblem", () => {
  it("is null when a configured service answered", () => {
    expect(convertProblem(health({}), null)).toBeNull();
  });

  it("is null when the service answered without its models: other formats still convert", () => {
    expect(convertProblem(health({ ready: false, missing: ["layout_heron.onnx"] }), null)).toBeNull();
  });

  it("says unconfigured when no service is configured", () => {
    expect(convertProblem(health({ configured: false, ok: false }), null)).toBe("unconfigured");
  });

  it("says converter-down when the configured service did not answer", () => {
    expect(convertProblem(health({ ok: false }), null)).toBe("converter-down");
  });

  it("says signed-out when the Switchboard refused an anonymous caller", () => {
    const refused = new VaultApiFailure(401, "UNAUTHENTICATED", "A verified bearer is required");
    expect(convertProblem(null, refused)).toBe("signed-out");
  });

  it("says no-answer when the Switchboard could not be asked", () => {
    const down = new VaultApiFailure(0, "UNREACHABLE", "Could not reach the vault: fetch failed");
    expect(convertProblem(null, down)).toBe("no-answer");
    expect(convertProblem(null, new VaultApiFailure(404, "UNKNOWN", "not found"))).toBe("no-answer");
    expect(convertProblem(null, new Error("boom"))).toBe("no-answer");
  });
});
