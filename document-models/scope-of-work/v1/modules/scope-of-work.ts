/**
 * The ScopeOfWork scope_of_work operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import { EditScopeOfWorkInput, scopeOfWorkModel } from "../definition.js";
import type { ScopeOfWorkStatusInput } from "../schema.js";

export const scopeOfWorkScopeOfWork = scopeOfWorkModel.module("scope_of_work", {
  operations: (scopes) => ({
    editScopeOfWork: scopes.global({
      description:
        "This operation allows a user to edit the basic details of a Scope of Work (SoW) document. ",
      input: EditScopeOfWorkInput,
      reduce(state, _input, { action }) {
        state.title = action.input.title ?? state.title;
        state.description = action.input.description ?? state.description;
        state.status =
          (action.input.status as ScopeOfWorkStatusInput) ?? state.status;
      },
    }),
  }),
});
