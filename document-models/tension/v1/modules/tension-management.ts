/**
 * The Tension tension-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddInvolvedRefInput,
  CreateTensionInput,
  DissolveTensionInput,
  ResolveTensionInput,
  tensionModel,
} from "../definition.js";

export const tensionTensionManagement = tensionModel.module(
  "tension-management",
  {
    description: "Tension lifecycle",
    operations: (scopes) => ({
      createTension: scopes.global({
        description: "Identify a new contradiction",
        input: CreateTensionInput,
        reduce(state, _input, { action }) {
          state.title = action.input.title;
          state.description = action.input.description;
          state.content = action.input.content || null;
          state.involvedRefs = action.input.involvedRefs;
          state.status = "OPEN";
          state.observedAt = action.input.observedAt;
          state.observedBy = action.input.observedBy || null;
        },
      }),
      resolveTension: scopes.global({
        description: "Mark as resolved with explanation",
        input: ResolveTensionInput,
        errors: {
          TensionAlreadyResolvedError: {
            code: "TENSION_ALREADY_RESOLVED",
            description: "Tension is not in OPEN status",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { TensionAlreadyResolvedError } },
        ) {
          if (state.status !== "OPEN")
            throw new TensionAlreadyResolvedError("Tension is not open");
          state.status = "RESOLVED";
          state.resolution = action.input.resolution;
          state.resolvedAt = action.input.resolvedAt;
        },
      }),
      dissolveTension: scopes.global({
        description: "Mark as dissolved (apparent, not real)",
        input: DissolveTensionInput,
        errors: {
          TensionAlreadyResolvedError: {
            code: "TENSION_ALREADY_RESOLVED",
            description: "Tension is not in OPEN status",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { TensionAlreadyResolvedError } },
        ) {
          if (state.status !== "OPEN")
            throw new TensionAlreadyResolvedError("Tension is not open");
          state.status = "DISSOLVED";
          state.resolution = action.input.resolution;
          state.resolvedAt = action.input.resolvedAt;
        },
      }),
      addInvolvedRef: scopes.global({
        description: "Add a note to the tension",
        input: AddInvolvedRefInput,
        reduce(state, _input, { action }) {
          if (!state.involvedRefs.includes(action.input.ref)) {
            state.involvedRefs.push(action.input.ref);
          }
        },
      }),
    }),
  },
);
