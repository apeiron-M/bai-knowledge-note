/**
 * The Observation observation-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  ArchiveObservationInput,
  CreateObservationInput,
  ImplementObservationInput,
  observationModel,
  PromoteObservationInput,
} from "../definition.js";

export const observationObservationManagement = observationModel.module(
  "observation-management",
  {
    description: "Observation lifecycle",
    operations: (scopes) => ({
      createObservation: scopes.global({
        description: "Capture a new friction signal",
        input: CreateObservationInput,
        reduce(state, _input, { action }) {
          state.title = action.input.title;
          state.description = action.input.description;
          state.content = action.input.content || null;
          state.category = action.input.category;
          state.status = "PENDING";
          state.observedAt = action.input.observedAt;
          state.observedBy = action.input.observedBy || null;
        },
      }),
      promoteObservation: scopes.global({
        description: "Promote to a permanent note",
        input: PromoteObservationInput,
        errors: {
          InvalidObservationTransitionError: {
            code: "INVALID_OBSERVATION_TRANSITION",
            description: "Only a PENDING observation can be promoted",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidObservationTransitionError } },
        ) {
          if (state.status !== "PENDING") {
            throw new InvalidObservationTransitionError(
              `Only a PENDING observation can be promoted (status is ${state.status})`,
            );
          }
          state.status = "PROMOTED";
          state.promotedTo = action.input.promotedTo;
          state.promotedAt = action.input.promotedAt;
        },
      }),
      implementObservation: scopes.global({
        description: "Mark as implemented in system",
        input: ImplementObservationInput,
        errors: {
          InvalidObservationTransitionError: {
            code: "INVALID_OBSERVATION_TRANSITION",
            description: "Only a PROMOTED observation can be implemented",
          },
        },
        reduce(
          state,
          _input,
          { errors: { InvalidObservationTransitionError } },
        ) {
          if (state.status !== "PROMOTED") {
            throw new InvalidObservationTransitionError(
              `Only a PROMOTED observation can be implemented (status is ${state.status})`,
            );
          }
          state.status = "IMPLEMENTED";
        },
      }),
      archiveObservation: scopes.global({
        description: "Archive observation",
        input: ArchiveObservationInput,
        errors: {
          InvalidObservationTransitionError: {
            code: "INVALID_OBSERVATION_TRANSITION",
            description: "Observation is already archived",
          },
        },
        reduce(
          state,
          _input,
          { errors: { InvalidObservationTransitionError } },
        ) {
          if (state.status === "ARCHIVED") {
            throw new InvalidObservationTransitionError(
              "Observation is already archived",
            );
          }
          state.status = "ARCHIVED";
        },
      }),
    }),
  },
);
