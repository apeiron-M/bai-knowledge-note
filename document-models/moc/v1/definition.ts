/**
 * Version 1 of the Moc document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const MocTier = ph.enum("MocTier", {
  values: ["HUB", "DOMAIN", "TOPIC"],
});

export const MocEntry = ph.object("MocEntry", {
  fields: {
    id: ph.OID({ required: true }),
    noteRef: ph.String({ required: true }),
    contextPhrase: ph.String({ required: true }),
    sortOrder: ph.Int({ required: true }),
    addedAt: ph.DateTime(),
    addedBy: ph.String(),
  },
});

export const MocTensionEntry = ph.object("MocTensionEntry", {
  fields: {
    id: ph.OID({ required: true }),
    description: ph.String({ required: true }),
    involvedRefs: ph.list(ph.String({ required: true }), { required: true }),
    addedAt: ph.DateTime(),
  },
});

export const MocState = ph.object("MocState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    orientation: ph.String(),
    tier: ph.ref(MocTier),
    coreIdeas: ph.list(ph.ref(MocEntry, { required: true }), {
      required: true,
    }),
    tensions: ph.list(ph.ref(MocTensionEntry, { required: true }), {
      required: true,
    }),
    openQuestions: ph.list(ph.String({ required: true }), { required: true }),
    agentNotes: ph.list(ph.String({ required: true }), { required: true }),
    parentRef: ph.String(),
    childRefs: ph.list(ph.String({ required: true }), { required: true }),
    noteCount: ph.Int(),
    createdAt: ph.DateTime(),
    updatedAt: ph.DateTime(),
    version: ph.String(),
  },
});

export const CreateMocInput = ph.input("CreateMocInput", {
  fields: {
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    orientation: ph.String({ required: true }),
    tier: ph.ref(MocTier, { required: true }),
    parentRef: ph.String(),
    createdAt: ph.DateTime({ required: true }),
  },
});

export const UpdateOrientationInput = ph.input("UpdateOrientationInput", {
  fields: {
    orientation: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UpdateDescriptionInput = ph.input("UpdateDescriptionInput", {
  fields: {
    description: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const AddCoreIdeaInput = ph.input("AddCoreIdeaInput", {
  fields: {
    id: ph.OID({ required: true }),
    noteRef: ph.String({ required: true }),
    contextPhrase: ph.String({ required: true }),
    sortOrder: ph.Int({ required: true }),
    addedAt: ph.DateTime({ required: true }),
    addedBy: ph.String(),
  },
});

export const UpdateCoreIdeaInput = ph.input("UpdateCoreIdeaInput", {
  fields: {
    id: ph.OID({ required: true }),
    contextPhrase: ph.String(),
    sortOrder: ph.Int(),
  },
});

export const RemoveCoreIdeaInput = ph.input("RemoveCoreIdeaInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const ReorderCoreIdeasInput = ph.input("ReorderCoreIdeasInput", {
  fields: { ids: ph.list(ph.OID({ required: true }), { required: true }) },
});

export const AddTensionInput = ph.input("AddTensionInput", {
  fields: {
    id: ph.OID({ required: true }),
    description: ph.String({ required: true }),
    involvedRefs: ph.list(ph.String({ required: true }), { required: true }),
    addedAt: ph.DateTime({ required: true }),
  },
});

export const RemoveTensionInput = ph.input("RemoveTensionInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const AddOpenQuestionInput = ph.input("AddOpenQuestionInput", {
  fields: { question: ph.String({ required: true }) },
});

export const RemoveOpenQuestionInput = ph.input("RemoveOpenQuestionInput", {
  fields: { question: ph.String({ required: true }) },
});

export const AddChildMocInput = ph.input("AddChildMocInput", {
  fields: { childRef: ph.String({ required: true }) },
});

export const RemoveChildMocInput = ph.input("RemoveChildMocInput", {
  fields: { childRef: ph.String({ required: true }) },
});

export const SetMetadataFieldInput = ph.input("SetMetadataFieldInput", {
  fields: {
    field: ph.String({ required: true }),
    value: ph.String(),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const mocModel = defineDocumentModel({
  id: "bai/moc",
  name: "Moc",
  description:
    "Map of Content — navigation and synthesis document organizing knowledge notes by topic. Hub → domain → topic hierarchy with core ideas, tensions, and traversal hints.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: MocState,
      initialValue: {
        title: null,
        description: null,
        orientation: null,
        tier: null,
        coreIdeas: [],
        tensions: [],
        openQuestions: [],
        agentNotes: [],
        parentRef: null,
        childRefs: [],
        noteCount: 0,
        createdAt: null,
        updatedAt: null,
        version: null,
      },
    },
  },
});
