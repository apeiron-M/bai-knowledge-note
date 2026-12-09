/**
 * The ResearchClaim claim-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddResearchConnectionInput,
  CreateClaimInput,
  RemoveResearchConnectionInput,
  researchClaimModel,
  UpdateClaimContentInput,
} from "../definition.js";

export const researchClaimClaimManagement = researchClaimModel.module(
  "claim-management",
  {
    description: "Research claim content management",
    operations: (scopes) => ({
      createClaim: scopes.global({
        description: "Create a research claim",
        input: CreateClaimInput,
        reduce(state, _input, { action }) {
          state.title = action.input.title;
          state.description = action.input.description;
          state.content = action.input.content;
          state.kind = action.input.kind;
          state.methodology = action.input.methodology;
          state.sources = action.input.sources;
          state.topics = action.input.topics;
        },
      }),
      addResearchConnection: scopes.global({
        description: "Add a connection to another research claim",
        input: AddResearchConnectionInput,
        reduce(state, _input, { action }) {
          state.connections.push({
            id: action.input.id,
            targetRef: action.input.targetRef,
            contextPhrase: action.input.contextPhrase,
          });
        },
      }),
      removeResearchConnection: scopes.global({
        description: "Remove a connection",
        input: RemoveResearchConnectionInput,
        reduce(state, _input, { action }) {
          state.connections = state.connections.filter(
            (c) => c.id !== action.input.id,
          );
        },
      }),
      updateClaimContent: scopes.global({
        description: "Update claim content",
        input: UpdateClaimContentInput,
        reduce(state, _input, { action }) {
          state.content = action.input.content;
        },
      }),
    }),
  },
);
