/**
 * Version 1 of the Tension document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const TensionStatus = ph.enum("TensionStatus", {
  values: ["OPEN", "RESOLVED", "DISSOLVED"],
});

export const TensionState = ph.object("TensionState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    content: ph.String(),
    involvedRefs: ph.list(ph.String({ required: true }), { required: true }),
    status: ph.ref(TensionStatus),
    observedAt: ph.DateTime(),
    observedBy: ph.String(),
    resolution: ph.String(),
    resolvedAt: ph.DateTime(),
  },
});

export const CreateTensionInput = ph.input("CreateTensionInput", {
  fields: {
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    content: ph.String(),
    involvedRefs: ph.list(ph.String({ required: true }), { required: true }),
    observedAt: ph.DateTime({ required: true }),
    observedBy: ph.String(),
  },
});

export const ResolveTensionInput = ph.input("ResolveTensionInput", {
  fields: {
    resolution: ph.String({ required: true }),
    resolvedAt: ph.DateTime({ required: true }),
  },
});

export const DissolveTensionInput = ph.input("DissolveTensionInput", {
  fields: {
    resolution: ph.String({ required: true }),
    resolvedAt: ph.DateTime({ required: true }),
  },
});

export const AddInvolvedRefInput = ph.input("AddInvolvedRefInput", {
  fields: { ref: ph.String({ required: true }) },
});

export const tensionModel = defineDocumentModel({
  id: "bai/tension",
  name: "Tension",
  description:
    "Unresolved contradiction — tracks conflicts between knowledge claims with involved references and resolution status.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: TensionState,
      initialValue: {
        title: null,
        description: null,
        content: null,
        involvedRefs: [],
        status: "OPEN",
        observedAt: null,
        observedBy: null,
        resolution: null,
        resolvedAt: null,
      },
    },
  },
});
