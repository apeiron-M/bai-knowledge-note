/**
 * The VaultConfig config-management operations of version 2: their errors and reducers.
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
import type {
  Dimension,
  DimensionConfig,
  MaintenanceCondition,
  MaintenanceConfig,
  VocabularyKey,
  VocabularyMap,
} from "../schema.js";

// The input enums map onto state keys through these tables. Because the
// inputs are enums, an unknown key is rejected by input validation before the
// reducer runs — the old "silently ignore, still bump updatedAt" branch is gone.
const DIMENSION_KEYS: Record<Dimension, keyof DimensionConfig> = {
  GRANULARITY: "granularity",
  ORGANIZATION: "organization",
  LINKING: "linking",
  PROCESSING: "processing",
  NAVIGATION: "navigation",
  MAINTENANCE: "maintenance",
  SCHEMA: "schema",
  AUTOMATION: "automation",
};

const VOCABULARY_KEYS: Record<VocabularyKey, keyof VocabularyMap> = {
  NOTES: "notes",
  INBOX: "inbox",
  REDUCE: "reduce",
  REFLECT: "reflect",
  REWEAVE: "reweave",
  VERIFY: "verify",
  RETHINK: "rethink",
  TOPIC_MAP: "topicMap",
  DESCRIPTION: "description",
};

const MAINTENANCE_KEYS: Record<MaintenanceCondition, keyof MaintenanceConfig> =
  {
    ORPHAN_THRESHOLD: "orphanThreshold",
    DANGLING_THRESHOLD: "danglingThreshold",
    INBOX_PRESSURE: "inboxPressure",
    OBSERVATION_ACCUMULATION: "observationAccumulation",
    TENSION_ACCUMULATION: "tensionAccumulation",
    MOC_OVERSIZE: "mocOversize",
    STALE_NOTE_DAYS: "staleNoteDays",
  };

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
        errors: {
          InvalidDimensionValueError: {
            code: "INVALID_DIMENSION_VALUE",
            description: "Position must be 1..5 and confidence 0..1",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidDimensionValueError } },
        ) {
          if (action.input.value < 1 || action.input.value > 5) {
            throw new InvalidDimensionValueError(
              `Dimension position must be within 1..5, got ${action.input.value}`,
            );
          }
          if (action.input.confidence < 0 || action.input.confidence > 1) {
            throw new InvalidDimensionValueError(
              `Dimension confidence must be within 0..1, got ${action.input.confidence}`,
            );
          }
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
          state.dimensions[DIMENSION_KEYS[action.input.dimension]] = {
            value: action.input.value,
            confidence: action.input.confidence,
            rationale: action.input.rationale || null,
          };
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
          state.vocabulary[VOCABULARY_KEYS[action.input.key]] =
            action.input.value;
          state.updatedAt = action.input.updatedAt;
        },
      }),
      updatePipelineConfig: scopes.global({
        description: "Update pipeline settings",
        input: UpdatePipelineConfigInput,
        errors: {
          InvalidPipelineConfigError: {
            code: "INVALID_PIPELINE_CONFIG",
            description: "extractionSelectivity must be a fraction in 0..1",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidPipelineConfigError } },
        ) {
          if (
            action.input.extractionSelectivity !== undefined &&
            action.input.extractionSelectivity !== null &&
            (action.input.extractionSelectivity < 0 ||
              action.input.extractionSelectivity > 1)
          ) {
            throw new InvalidPipelineConfigError(
              `extractionSelectivity must be within 0..1, got ${action.input.extractionSelectivity}`,
            );
          }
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
        errors: {
          InvalidThresholdError: {
            code: "INVALID_THRESHOLD",
            description: "A maintenance threshold cannot be negative",
          },
        },
        reduce(state, _input, { action, errors: { InvalidThresholdError } }) {
          if (action.input.threshold < 0) {
            throw new InvalidThresholdError(
              `A maintenance threshold cannot be negative, got ${action.input.threshold}`,
            );
          }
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
          state.maintenance[MAINTENANCE_KEYS[action.input.condition]] =
            action.input.threshold;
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
