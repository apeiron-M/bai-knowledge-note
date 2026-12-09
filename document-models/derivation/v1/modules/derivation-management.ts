/**
 * The Derivation derivation-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddReseedEntryInput,
  AddSignalInput,
  derivationModel,
  InitializeDerivationInput,
  UpdateDimensionRationaleInput,
} from "../definition.js";

export const derivationDerivationManagement = derivationModel.module(
  "derivation-management",
  {
    description: "Derivation audit trail",
    operations: (scopes) => ({
      initializeDerivation: scopes.global({
        description: "Initialize derivation record",
        input: InitializeDerivationInput,
        reduce(state, _input, { action }) {
          state.engineVersion = action.input.engineVersion;
          state.derivedAt = action.input.derivedAt;
        },
      }),
      addSignal: scopes.global({
        description: "Record a user signal that influenced derivation",
        input: AddSignalInput,
        reduce(state, _input, { action }) {
          state.signals.push({
            id: action.input.id,
            utterance: action.input.utterance,
            influencedDimensions: action.input.influencedDimensions,
            interpretation: action.input.interpretation,
          });
        },
      }),
      addReseedEntry: scopes.global({
        description: "Record a re-derivation event",
        input: AddReseedEntryInput,
        reduce(state, _input, { action }) {
          state.reseedHistory.push({
            id: action.input.id,
            reseededAt: action.input.reseededAt,
            reason: action.input.reason,
            changes: action.input.changes,
          });
        },
      }),
      updateDimensionRationale: scopes.global({
        description: "Update rationale for a dimension position",
        input: UpdateDimensionRationaleInput,
        reduce(state, _input, { action }) {
          const existing = state.dimensionRationale.findIndex(
            (d) => d.dimension === action.input.dimension,
          );
          const entry = {
            dimension: action.input.dimension,
            position: action.input.position,
            confidence: action.input.confidence,
            rationale: action.input.rationale,
            supportingClaims: action.input.supportingClaims,
            failureModes: action.input.failureModes,
          };
          if (existing >= 0) {
            state.dimensionRationale[existing] = entry;
          } else {
            state.dimensionRationale.push(entry);
          }
        },
      }),
    }),
  },
);
