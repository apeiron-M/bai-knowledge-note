/**
 * Version 1 of the VaultConfig document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const DimensionPosition = ph.object("DimensionPosition", {
  fields: {
    value: ph.Int({ required: true }),
    confidence: ph.Float({ required: true }),
    rationale: ph.String(),
  },
});

export const DimensionConfig = ph.object("DimensionConfig", {
  fields: {
    granularity: ph.ref(DimensionPosition, { required: true }),
    organization: ph.ref(DimensionPosition, { required: true }),
    linking: ph.ref(DimensionPosition, { required: true }),
    processing: ph.ref(DimensionPosition, { required: true }),
    navigation: ph.ref(DimensionPosition, { required: true }),
    maintenance: ph.ref(DimensionPosition, { required: true }),
    schema: ph.ref(DimensionPosition, { required: true }),
    automation: ph.ref(DimensionPosition, { required: true }),
  },
});

export const VocabularyMap = ph.object("VocabularyMap", {
  fields: {
    notes: ph.String({ required: true }),
    inbox: ph.String({ required: true }),
    reduce: ph.String({ required: true }),
    reflect: ph.String({ required: true }),
    reweave: ph.String({ required: true }),
    verify: ph.String({ required: true }),
    rethink: ph.String({ required: true }),
    topicMap: ph.String({ required: true }),
    description: ph.String({ required: true }),
  },
});

export const PipelineDepth = ph.enum("PipelineDepth", {
  values: ["QUICK", "STANDARD", "DEEP"],
});

export const PipelineConfig = ph.object("PipelineConfig", {
  fields: {
    depth: ph.ref(PipelineDepth, { required: true }),
    autoChain: ph.Boolean({ required: true }),
    extractionSelectivity: ph.Float({ required: true }),
  },
});

export const MaintenanceConfig = ph.object("MaintenanceConfig", {
  fields: {
    orphanThreshold: ph.Int({ required: true }),
    danglingThreshold: ph.Int({ required: true }),
    inboxPressure: ph.Int({ required: true }),
    observationAccumulation: ph.Int({ required: true }),
    tensionAccumulation: ph.Int({ required: true }),
    mocOversize: ph.Int({ required: true }),
    staleNoteDays: ph.Int({ required: true }),
  },
});

export const ExtractionCategory = ph.object("ExtractionCategory", {
  fields: {
    id: ph.OID({ required: true }),
    name: ph.String({ required: true }),
    description: ph.String({ required: true }),
    active: ph.Boolean({ required: true }),
  },
});

export const NoteSchemaConfig = ph.object("NoteSchemaConfig", {
  fields: {
    requiredFields: ph.list(ph.String({ required: true }), { required: true }),
    optionalFields: ph.list(ph.String({ required: true }), { required: true }),
    kindValues: ph.list(ph.String({ required: true }), { required: true }),
    confidenceValues: ph.list(ph.String({ required: true }), {
      required: true,
    }),
  },
});

export const MocSchemaConfig = ph.object("MocSchemaConfig", {
  fields: {
    requiredFields: ph.list(ph.String({ required: true }), { required: true }),
    tierValues: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const VaultConfigState = ph.object("VaultConfigState", {
  fields: {
    name: ph.String(),
    domain: ph.String(),
    dimensions: ph.ref(DimensionConfig),
    vocabulary: ph.ref(VocabularyMap),
    features: ph.list(ph.String({ required: true }), { required: true }),
    pipeline: ph.ref(PipelineConfig),
    maintenance: ph.ref(MaintenanceConfig),
    extractionCategories: ph.list(
      ph.ref(ExtractionCategory, { required: true }),
      { required: true },
    ),
    noteSchema: ph.ref(NoteSchemaConfig),
    mocSchema: ph.ref(MocSchemaConfig),
    updatedAt: ph.DateTime(),
  },
});

export const InitializeConfigInput = ph.input("InitializeConfigInput", {
  fields: {
    name: ph.String({ required: true }),
    domain: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UpdateDimensionInput = ph.input("UpdateDimensionInput", {
  fields: {
    dimension: ph.String({ required: true }),
    value: ph.Int({ required: true }),
    confidence: ph.Float({ required: true }),
    rationale: ph.String(),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UpdateVocabularyInput = ph.input("UpdateVocabularyInput", {
  fields: {
    key: ph.String({ required: true }),
    value: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UpdatePipelineConfigInput = ph.input("UpdatePipelineConfigInput", {
  fields: {
    depth: ph.ref(PipelineDepth),
    autoChain: ph.Boolean(),
    extractionSelectivity: ph.Float(),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UpdateMaintenanceThresholdInput = ph.input(
  "UpdateMaintenanceThresholdInput",
  {
    fields: {
      condition: ph.String({ required: true }),
      threshold: ph.Int({ required: true }),
      updatedAt: ph.DateTime({ required: true }),
    },
  },
);

export const AddExtractionCategoryInput = ph.input(
  "AddExtractionCategoryInput",
  {
    fields: {
      id: ph.OID({ required: true }),
      name: ph.String({ required: true }),
      description: ph.String({ required: true }),
      active: ph.Boolean({ required: true }),
    },
  },
);

export const ToggleExtractionCategoryInput = ph.input(
  "ToggleExtractionCategoryInput",
  {
    fields: {
      id: ph.OID({ required: true }),
      active: ph.Boolean({ required: true }),
    },
  },
);

export const ToggleFeatureInput = ph.input("ToggleFeatureInput", {
  fields: {
    feature: ph.String({ required: true }),
    enabled: ph.Boolean({ required: true }),
  },
});

export const vaultConfigModel = defineDocumentModel({
  id: "bai/vault-config",
  name: "VaultConfig",
  description:
    "Live vault configuration — singleton document controlling the 8-dimension parameter space, vocabulary mapping, pipeline settings, and maintenance thresholds.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: VaultConfigState,
      initialValue: {
        name: null,
        domain: null,
        dimensions: null,
        vocabulary: null,
        features: [],
        pipeline: null,
        maintenance: null,
        extractionCategories: [],
        noteSchema: null,
        mocSchema: null,
        updatedAt: null,
      },
    },
  },
});
