/**
 * The KnowledgeNote local operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import { knowledgeNoteModel, SetLastViewedInput } from "../definition.js";

export const knowledgeNoteLocal = knowledgeNoteModel.module("local", {
  description: "Per-user local state",
  operations: (scopes) => ({
    setLastViewed: scopes.local({
      description: "Update the local lastViewedAt timestamp",
      input: SetLastViewedInput,
      reduce(state, _input, { action }) {
        state.lastViewedAt = action.input.lastViewedAt;
      },
    }),
  }),
});
