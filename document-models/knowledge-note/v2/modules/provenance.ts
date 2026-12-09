/**
 * The KnowledgeNote provenance operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import { knowledgeNoteModel, SetProvenanceInput } from "../definition.js";

export const knowledgeNoteProvenance = knowledgeNoteModel.module("provenance", {
  description: "Source tracking",
  operations: (scopes) => ({
    setProvenance: scopes.global({
      description:
        "Record author, source origin, session ID, and creation timestamp",
      input: SetProvenanceInput,
      errors: {
        ProvenanceCreatedAtImmutableError: {
          code: "PROVENANCE_CREATED_AT_IMMUTABLE",
          description:
            "provenance.createdAt cannot change once set; author and sourceOrigin can",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { ProvenanceCreatedAtImmutableError } },
      ) {
        // createdAt is written once. Author and origin may be corrected later
        // (the editor offers that), but the creation time is not negotiable —
        // pass the existing value back unchanged.
        if (
          state.provenance &&
          action.input.createdAt !== state.provenance.createdAt
        ) {
          throw new ProvenanceCreatedAtImmutableError(
            `provenance.createdAt is ${state.provenance.createdAt} and cannot be changed`,
          );
        }
        // Before the top-level `updatedAt`, setting provenance last replaced the
        // note's only timestamp with createdAt, discarding the edits before it.
        const lastTouched = state.updatedAt || action.input.createdAt;
        state.provenance = {
          author: action.input.author,
          sourceOrigin: action.input.sourceOrigin,
          sessionId: action.input.sessionId || null,
          createdAt: action.input.createdAt,
          updatedAt: lastTouched,
        };
        if (!state.updatedAt) state.updatedAt = action.input.createdAt;
      },
    }),
  }),
});
