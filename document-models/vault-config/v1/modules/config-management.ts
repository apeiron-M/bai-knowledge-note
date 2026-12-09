/**
 * The VaultConfig config-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddExtractionCategoryInput,
  InitializeConfigInput,
  ToggleExtractionCategoryInput,
  ToggleFeatureInput,
  UpdateDimensionInput,
  UpdateMaintenanceThresholdInput,
  UpdatePipelineConfigInput,
  UpdateVocabularyInput,
  vaultConfigModel,
} from "../definition.js";

export const vaultConfigConfigManagement = vaultConfigModel.module(
  "config-management",
  {
    description: "Vault configuration lifecycle",
    operations: (scopes) => ({
      initializeConfig: scopes.global({
        description: "Initialize vault configuration with name and domain",
        input: InitializeConfigInput,
        reduce(state, _input, { action }) {
          state.name = action.input.name;
          state.domain = action.input.domain;
          state.updatedAt = action.input.updatedAt;
        },
      }),
      updateDimension: scopes.global({
        description: "Update a dimension position",
        input: UpdateDimensionInput,
        reduce(state, _input, { action }) {
          if (!state.dimensions)
            state.dimensions = {
              granularity: { value: 3, confidence: 0.5, rationale: null },
              organization: { value: 3, confidence: 0.5, rationale: null },
              linking: { value: 3, confidence: 0.5, rationale: null },
              processing: { value: 3, confidence: 0.5, rationale: null },
              navigation: { value: 3, confidence: 0.5, rationale: null },
              maintenance: { value: 3, confidence: 0.5, rationale: null },
              schema: { value: 3, confidence: 0.5, rationale: null },
              automation: { value: 3, confidence: 0.5, rationale: null },
            };
          const DIMENSION_KEYS = [
            "granularity",
            "organization",
            "linking",
            "processing",
            "navigation",
            "maintenance",
            "schema",
            "automation",
          ] as const;
          const dim = DIMENSION_KEYS.find((k) => k === action.input.dimension);
          if (dim) {
            state.dimensions[dim] = {
              value: action.input.value,
              confidence: action.input.confidence,
              rationale: action.input.rationale || null,
            };
          }
          state.updatedAt = action.input.updatedAt;
        },
      }),
      updateVocabulary: scopes.global({
        description: "Update a vocabulary term",
        input: UpdateVocabularyInput,
        reduce(state, _input, { action }) {
          if (!state.vocabulary)
            state.vocabulary = {
              notes: "notes",
              inbox: "inbox",
              reduce: "reduce",
              reflect: "reflect",
              reweave: "reweave",
              verify: "verify",
              rethink: "rethink",
              topicMap: "topic map",
              description: "description",
            };
          const VOCABULARY_KEYS = [
            "notes",
            "inbox",
            "reduce",
            "reflect",
            "reweave",
            "verify",
            "rethink",
            "topicMap",
            "description",
          ] as const;
          const key = VOCABULARY_KEYS.find((k) => k === action.input.key);
          if (key) {
            state.vocabulary[key] = action.input.value;
          }
          state.updatedAt = action.input.updatedAt;
        },
      }),
      updatePipelineConfig: scopes.global({
        description: "Update pipeline settings",
        input: UpdatePipelineConfigInput,
        reduce(state, _input, { action }) {
          if (!state.pipeline)
            state.pipeline = {
              depth: "STANDARD",
              autoChain: false,
              extractionSelectivity: 0.1,
            };
          if (action.input.depth) state.pipeline.depth = action.input.depth;
          if (
            action.input.autoChain !== undefined &&
            action.input.autoChain !== null
          )
            state.pipeline.autoChain = action.input.autoChain;
          if (
            action.input.extractionSelectivity !== undefined &&
            action.input.extractionSelectivity !== null
          )
            state.pipeline.extractionSelectivity =
              action.input.extractionSelectivity;
          state.updatedAt = action.input.updatedAt;
        },
      }),
      updateMaintenanceThreshold: scopes.global({
        description: "Update a maintenance threshold",
        input: UpdateMaintenanceThresholdInput,
        reduce(state, _input, { action }) {
          if (!state.maintenance)
            state.maintenance = {
              orphanThreshold: 1,
              danglingThreshold: 1,
              inboxPressure: 5,
              observationAccumulation: 10,
              tensionAccumulation: 5,
              mocOversize: 40,
              staleNoteDays: 30,
            };
          const MAINTENANCE_KEYS = [
            "orphanThreshold",
            "danglingThreshold",
            "inboxPressure",
            "observationAccumulation",
            "tensionAccumulation",
            "mocOversize",
            "staleNoteDays",
          ] as const;
          const condition = MAINTENANCE_KEYS.find(
            (k) => k === action.input.condition,
          );
          if (condition) {
            state.maintenance[condition] = action.input.threshold;
          }
          state.updatedAt = action.input.updatedAt;
        },
      }),
      addExtractionCategory: scopes.global({
        description: "Add an extraction category",
        input: AddExtractionCategoryInput,
        reduce(state, _input, { action }) {
          state.extractionCategories.push({
            id: action.input.id,
            name: action.input.name,
            description: action.input.description,
            active: action.input.active,
          });
        },
      }),
      toggleExtractionCategory: scopes.global({
        description: "Enable/disable an extraction category",
        input: ToggleExtractionCategoryInput,
        reduce(state, _input, { action }) {
          const cat = state.extractionCategories.find(
            (c) => c.id === action.input.id,
          );
          if (cat) cat.active = action.input.active;
        },
      }),
      toggleFeature: scopes.global({
        description: "Enable/disable a feature block",
        input: ToggleFeatureInput,
        reduce(state, _input, { action }) {
          if (
            action.input.enabled &&
            !state.features.includes(action.input.feature)
          ) {
            state.features.push(action.input.feature);
          } else if (!action.input.enabled) {
            state.features = state.features.filter(
              (f) => f !== action.input.feature,
            );
          }
        },
      }),
    }),
  },
);
