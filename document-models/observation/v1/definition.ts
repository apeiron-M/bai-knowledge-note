/**
 * Version 1 of the Observation document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const ObservationCategory = ph.enum("ObservationCategory", {
  values: ["METHODOLOGY", "PROCESS", "FRICTION", "SURPRISE", "QUALITY"],
});

export const ObservationStatus = ph.enum("ObservationStatus", {
  values: ["PENDING", "PROMOTED", "IMPLEMENTED", "ARCHIVED"],
});

export const ObservationState = ph.object("ObservationState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    content: ph.String(),
    category: ph.ref(ObservationCategory),
    status: ph.ref(ObservationStatus),
    observedAt: ph.DateTime(),
    observedBy: ph.String(),
    promotedTo: ph.String(),
    promotedAt: ph.DateTime(),
  },
});

export const CreateObservationInput = ph.input("CreateObservationInput", {
  fields: {
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    content: ph.String(),
    category: ph.ref(ObservationCategory, { required: true }),
    observedAt: ph.DateTime({ required: true }),
    observedBy: ph.String(),
  },
});

export const PromoteObservationInput = ph.input("PromoteObservationInput", {
  fields: {
    promotedTo: ph.String({ required: true }),
    promotedAt: ph.DateTime({ required: true }),
  },
});

export const ImplementObservationInput = ph.input("ImplementObservationInput", {
  fields: { updatedAt: ph.DateTime({ required: true }) },
});

export const ArchiveObservationInput = ph.input("ArchiveObservationInput", {
  fields: { updatedAt: ph.DateTime({ required: true }) },
});

export const observationModel = defineDocumentModel({
  id: "bai/observation",
  name: "Observation",
  description:
    "Operational learning signal — captures friction, surprises, methodology insights, and quality observations from knowledge processing.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: ObservationState,
      initialValue: {
        title: null,
        description: null,
        content: null,
        category: null,
        status: "PENDING",
        observedAt: null,
        observedBy: null,
        promotedTo: null,
        promotedAt: null,
      },
    },
  },
});
