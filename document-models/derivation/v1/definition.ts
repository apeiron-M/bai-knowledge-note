/**
 * Version 1 of the Derivation document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const DerivationSignal = ph.object("DerivationSignal", {
  fields: {
    id: ph.OID({ required: true }),
    utterance: ph.String({ required: true }),
    influencedDimensions: ph.list(ph.String({ required: true }), {
      required: true,
    }),
    interpretation: ph.String({ required: true }),
  },
});

export const DimensionRationale = ph.object("DimensionRationale", {
  fields: {
    dimension: ph.String({ required: true }),
    position: ph.Int({ required: true }),
    confidence: ph.Float({ required: true }),
    rationale: ph.String({ required: true }),
    supportingClaims: ph.list(ph.String({ required: true }), {
      required: true,
    }),
    failureModes: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const ClaimReference = ph.object("ClaimReference", {
  fields: {
    id: ph.OID({ required: true }),
    claimRef: ph.String({ required: true }),
    supportsDecision: ph.String({ required: true }),
    strength: ph.String({ required: true }),
  },
});

export const FeatureDecision = ph.object("FeatureDecision", {
  fields: {
    feature: ph.String({ required: true }),
    enabled: ph.Boolean({ required: true }),
    rationale: ph.String({ required: true }),
    supportingClaims: ph.list(ph.String({ required: true }), {
      required: true,
    }),
  },
});

export const CoherenceCheck = ph.object("CoherenceCheck", {
  fields: {
    dimensionPair: ph.list(ph.String({ required: true }), { required: true }),
    coherent: ph.Boolean({ required: true }),
    explanation: ph.String({ required: true }),
  },
});

export const ReseedEntry = ph.object("ReseedEntry", {
  fields: {
    id: ph.OID({ required: true }),
    reseededAt: ph.DateTime({ required: true }),
    reason: ph.String({ required: true }),
    changes: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const DerivationState = ph.object("DerivationState", {
  fields: {
    engineVersion: ph.String(),
    derivedAt: ph.DateTime(),
    signals: ph.list(ph.ref(DerivationSignal, { required: true }), {
      required: true,
    }),
    dimensionRationale: ph.list(
      ph.ref(DimensionRationale, { required: true }),
      { required: true },
    ),
    claimReferences: ph.list(ph.ref(ClaimReference, { required: true }), {
      required: true,
    }),
    featureDecisions: ph.list(ph.ref(FeatureDecision, { required: true }), {
      required: true,
    }),
    coherenceResults: ph.list(ph.ref(CoherenceCheck, { required: true }), {
      required: true,
    }),
    reseedHistory: ph.list(ph.ref(ReseedEntry, { required: true }), {
      required: true,
    }),
  },
});

export const InitializeDerivationInput = ph.input("InitializeDerivationInput", {
  fields: {
    engineVersion: ph.String({ required: true }),
    derivedAt: ph.DateTime({ required: true }),
  },
});

export const AddSignalInput = ph.input("AddSignalInput", {
  fields: {
    id: ph.OID({ required: true }),
    utterance: ph.String({ required: true }),
    influencedDimensions: ph.list(ph.String({ required: true }), {
      required: true,
    }),
    interpretation: ph.String({ required: true }),
  },
});

export const AddReseedEntryInput = ph.input("AddReseedEntryInput", {
  fields: {
    id: ph.OID({ required: true }),
    reseededAt: ph.DateTime({ required: true }),
    reason: ph.String({ required: true }),
    changes: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const UpdateDimensionRationaleInput = ph.input(
  "UpdateDimensionRationaleInput",
  {
    fields: {
      dimension: ph.String({ required: true }),
      position: ph.Int({ required: true }),
      confidence: ph.Float({ required: true }),
      rationale: ph.String({ required: true }),
      supportingClaims: ph.list(ph.String({ required: true }), {
        required: true,
      }),
      failureModes: ph.list(ph.String({ required: true }), { required: true }),
    },
  },
);

export const derivationModel = defineDocumentModel({
  id: "bai/derivation",
  name: "Derivation",
  description:
    "Derivation record — audit trail of vault configuration decisions backed by research claims, dimension rationale, and coherence checks.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: DerivationState,
      initialValue: {
        engineVersion: null,
        derivedAt: null,
        signals: [],
        dimensionRationale: [],
        claimReferences: [],
        featureDecisions: [],
        coherenceResults: [],
        reseedHistory: [],
      },
    },
  },
});
