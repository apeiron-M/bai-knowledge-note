import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { vaultError } from "./vault-error.js";

const logged = vi.fn();
beforeEach(() => {
  logged.mockReset();
  vi.spyOn(console, "error").mockImplementation(logged);
});
afterEach(() => vi.restoreAllMocks());

/** What a GraphQL client throws: its status, then the whole answer and the question */
const dump = (status: number, response: Record<string, unknown>) =>
  new Error(
    `GraphQL Error (Code: ${status}): ${JSON.stringify({
      response: { ...response, status, headers: {} },
      request: { query: "query Tree { document { id } }", variables: {} },
    })}`,
  );

it("reads a refused sign-in out of a client's dump", () => {
  const error = dump(401, {
    error: '{"error":"Credentials no longer valid"}',
    body: '{"error":"Credentials no longer valid"}',
  });
  expect(vaultError(error)).toBe(
    "We couldn't confirm your sign-in. Try again in a moment. If it keeps happening, sign in again.",
  );
  expect(logged).toHaveBeenCalledWith(expect.any(String), error);
});

it.each([
  [
    dump(403, { errors: [{ message: "Forbidden" }] }),
    "You don't have access to it.",
  ],
  [dump(404, {}), "It may have been deleted or moved."],
  [dump(503, {}), "Please try again in a moment."],
  [new TypeError("Failed to fetch"), "Check your connection and try again."],
  [new TypeError("Load failed"), "Check your connection and try again."],
  [new Error("reactor responded HTTP 500"), "Please try again."],
])("says what to do now: %#", (error, now) => {
  expect(vaultError(error, "open this note")).toBe(
    `We couldn't open this note. ${now}`,
  );
  expect(logged).toHaveBeenCalledTimes(1);
});

it("knows the vault's own refusals, by their code and by their words", () => {
  const code = Object.assign(new Error("Docling is not set up"), {
    status: 503,
    code: "CONVERT_NOT_CONFIGURED",
  });
  expect(vaultError(code)).toBe(
    "Reading files isn't set up here yet. Ask whoever looks after your workspace.",
  );
  expect(vaultError(new Error("Tension is not open"))).toBe(
    "This contradiction is already closed.",
  );
  expect(
    vaultError(
      dump(200, { errors: [{ message: "Goal cannot depend on itself" }] }),
    ),
  ).toBe("A goal can't depend on itself.");
});

it("keeps a sentence that was written for people", () => {
  expect(vaultError(new Error("This note is already in the map."))).toBe(
    "This note is already in the map.",
  );
});
