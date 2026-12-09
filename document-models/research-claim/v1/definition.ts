/**
 * Version 1 of the ResearchClaim document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const ResearchConnection = ph.object("ResearchConnection", {
  fields: {
    id: ph.OID({ required: true }),
    targetRef: ph.String({ required: true }),
    contextPhrase: ph.String({ required: true }),
  },
});

export const ResearchClaimState = ph.object("ResearchClaimState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    content: ph.String(),
    kind: ph.String(),
    methodology: ph.list(ph.String({ required: true }), { required: true }),
    sources: ph.list(ph.String({ required: true }), { required: true }),
    topics: ph.list(ph.String({ required: true }), { required: true }),
    connections: ph.list(ph.ref(ResearchConnection, { required: true }), {
      required: true,
    }),
  },
});

export const CreateClaimInput = ph.input("CreateClaimInput", {
  fields: {
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    content: ph.String({ required: true }),
    kind: ph.String({ required: true }),
    methodology: ph.list(ph.String({ required: true }), { required: true }),
    sources: ph.list(ph.String({ required: true }), { required: true }),
    topics: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const AddResearchConnectionInput = ph.input(
  "AddResearchConnectionInput",
  {
    fields: {
      id: ph.OID({ required: true }),
      targetRef: ph.String({ required: true }),
      contextPhrase: ph.String({ required: true }),
    },
  },
);

export const RemoveResearchConnectionInput = ph.input(
  "RemoveResearchConnectionInput",
  { fields: { id: ph.OID({ required: true }) } },
);

export const UpdateClaimContentInput = ph.input("UpdateClaimContentInput", {
  fields: { content: ph.String({ required: true }) },
});

export const researchClaimModel = defineDocumentModel({
  id: "bai/research-claim",
  name: "ResearchClaim",
  description:
    "Bundled research claim — one of 249 interconnected claims about tools for thought, knowledge management, and agent-native cognitive architecture. Read-heavy, populated by maintainers.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: ResearchClaimState,
      initialValue: {
        title: null,
        description: null,
        content: null,
        kind: null,
        methodology: [],
        sources: [],
        topics: [],
        connections: [],
      },
    },
  },
});
