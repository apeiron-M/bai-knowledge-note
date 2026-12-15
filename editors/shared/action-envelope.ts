import { generateActionId } from "document-model";

export type EnvelopeInput = {
  type: string;
  input: Record<string, unknown>;
  scope?: string;
};

/**
 * Fill in the envelope fields an `ActionInput` requires but callers
 * shouldn't have to invent: an id, a timestamp and a scope. An action
 * persisted without an `id` breaks the sync stream for every client
 * (non-nullable `Action.id`), which is exactly the incident the Python
 * tooling guards against — keep the two implementations in lockstep.
 *
 * The reactor does not run a batch in the order it was sent. On a document
 * that runs base-reducer 3 (every document created on Powerhouse 6.3) it
 * sorts a job's actions by `timestampUtcMs`, then by id. So the batch shares
 * one timestamp and takes its ids from `generateActionId()`, which makes
 * UUIDv7 ids that increase in the order they are made, and the reactor runs
 * the actions in the order given. With random ids a SUBMIT_FOR_REVIEW could
 * run before the SET_TITLE it follows.
 */
export function toEnvelopes(
  actions: readonly EnvelopeInput[],
  now: Date = new Date(),
) {
  const timestampUtcMs = now.toISOString();
  return actions.map((action) => ({
    id: generateActionId(),
    timestampUtcMs,
    scope: action.scope ?? "global",
    type: action.type,
    input: action.input,
  }));
}
