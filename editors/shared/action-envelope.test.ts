import { compareCanonical } from "@powerhousedao/shared/document-model";
import { describe, expect, it } from "vitest";
import { toEnvelopes } from "./action-envelope.js";

type Envelope = { id: string; timestampUtcMs: string; type: string };

/** The order the reactor runs a job's actions in on base-reducer 3, worked out from the envelopes alone. */
function runOrder(envelopes: readonly Envelope[]): string[] {
  const rows = envelopes.map((action) => ({ id: "", timestampUtcMs: action.timestampUtcMs, action }));
  return rows
    .reverse()
    .sort((a, b) => compareCanonical(a as never, b as never))
    .map((row) => row.action.type);
}

const batch = (n: number) => Array.from({ length: n }, (_, i) => ({ type: `ACTION_${i}`, input: {} }));

describe("toEnvelopes", () => {
  it("gives the batch one timestamp and fills the scope", () => {
    const now = new Date("2026-12-15T10:00:00.000Z");
    const out = toEnvelopes([{ type: "A", input: {} }, { type: "B", input: {}, scope: "document" }], now);
    expect(out.map((a) => a.timestampUtcMs)).toEqual(["2026-12-15T10:00:00.000Z", "2026-12-15T10:00:00.000Z"]);
    expect(out.map((a) => a.scope)).toEqual(["global", "document"]);
  });

  it("is run by the reactor in the order given", () => {
    const actions = batch(300);
    expect(runOrder(toEnvelopes(actions))).toEqual(actions.map((a) => a.type));
  });

  it("keeps two batches made one after the other in order", () => {
    const now = new Date();
    const first = toEnvelopes(batch(50), now), second = toEnvelopes([{ type: "LATER", input: {} }], now);
    expect(runOrder([...first, ...second]).at(-1)).toBe("LATER");
  });

  // Why the ids matter: the same batch with random ids is not run in order.
  it("would not be run in order with random ids", () => {
    const actions = batch(300), at = new Date().toISOString();
    const random = actions.map((a) => ({ ...a, id: crypto.randomUUID(), timestampUtcMs: at }));
    expect(runOrder(random)).not.toEqual(actions.map((a) => a.type));
  });
});
