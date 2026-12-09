/**
 * The KnowledgeNote provenance operations of version 1: their errors and reducers.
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
      reduce(state, _input, { action }) {
        state.provenance = {
          author: action.input.author,
          sourceOrigin: action.input.sourceOrigin,
          sessionId: action.input.sessionId || null,
          createdAt: action.input.createdAt,
          updatedAt: action.input.createdAt,
        };
      },
    }),
  }),
});
