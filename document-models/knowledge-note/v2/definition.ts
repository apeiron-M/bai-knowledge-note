/**
 * Version 2 of the KnowledgeNote document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const NoteStatus = ph.enum("NoteStatus", {
  values: ["DRAFT", "IN_REVIEW", "CANONICAL", "ARCHIVED"],
});

export const SourceOrigin = ph.enum("SourceOrigin", {
  values: ["MANUAL", "SESSION_MINE", "IMPORT", "DERIVED"],
});

export const LinkType = ph.enum("LinkType", {
  values: [
    "RELATES_TO",
    "BUILDS_ON",
    "CONTRADICTS",
    "SUPERSEDES",
    "DERIVED_FROM",
  ],
});

export const NoteType = ph.enum("NoteType", {
  values: [
    "CONCEPT",
    "DECISION",
    "PATTERN",
    "OBSERVATION",
    "PROCEDURE",
    "ARCHITECTURE",
    "BUG_PATTERN",
    "INTEGRATION",
    "WORKFLOW",
    "REFERENCE",
  ],
});

export const Provenance = ph.object("Provenance", {
  fields: {
    author: ph.String(),
    sourceOrigin: ph.ref(SourceOrigin),
    sessionId: ph.String(),
    createdAt: ph.DateTime(),
    updatedAt: ph.DateTime(),
  },
});

export const NoteLink = ph.object("NoteLink", {
  fields: {
    id: ph.OID({ required: true }),
    targetDocumentId: ph.String(),
    targetTitle: ph.String(),
    linkType: ph.ref(LinkType),
  },
});

export const Topic = ph.object("Topic", {
  fields: {
    id: ph.OID({ required: true }),
    name: ph.String({ required: true }),
    topicDocumentId: ph.String(),
  },
});

export const LifecycleEvent = ph.object("LifecycleEvent", {
  fields: {
    id: ph.OID({ required: true }),
    fromStatus: ph.ref(NoteStatus),
    toStatus: ph.ref(NoteStatus),
    actor: ph.String(),
    timestamp: ph.DateTime(),
    comment: ph.String(),
  },
});

export const KnowledgeNoteState = ph.object("KnowledgeNoteState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    noteType: ph.ref(NoteType),
    content: ph.String(),
    status: ph.ref(NoteStatus),
    provenance: ph.ref(Provenance),
    links: ph.list(ph.ref(NoteLink, { required: true }), { required: true }),
    topics: ph.list(ph.ref(Topic, { required: true }), { required: true }),
    scope: ph.String(),
    confidence: ph.String(),
    severity: ph.String(),
    editor: ph.String(),
    models: ph.list(ph.String({ required: true }), { required: true }),
    hooksUsed: ph.list(ph.String({ required: true }), { required: true }),
    dispatchTargets: ph.list(ph.String({ required: true }), { required: true }),
    modelId: ph.String(),
    modules: ph.list(ph.String({ required: true }), { required: true }),
    version: ph.String(),
    filePath: ph.String(),
    computes: ph.String(),
    inputs: ph.list(ph.String({ required: true }), { required: true }),
    outputs: ph.list(ph.String({ required: true }), { required: true }),
    consumedBy: ph.list(ph.String({ required: true }), { required: true }),
    context: ph.String(),
    alternatives: ph.list(ph.String({ required: true }), { required: true }),
    consequences: ph.list(ph.String({ required: true }), { required: true }),
    decisionStatus: ph.String(),
    model: ph.String(),
    sourceType: ph.String(),
    targetType: ph.String(),
    relationType: ph.String(),
    cardinality: ph.String(),
    errorMessage: ph.String(),
    rootCause: ph.String(),
    correctPattern: ph.String(),
    lifecycleEvents: ph.list(ph.ref(LifecycleEvent, { required: true }), {
      required: true,
    }),
    updatedAt: ph.DateTime(),
  },
});

export const PersonalTag = ph.object("PersonalTag", {
  fields: {
    id: ph.OID({ required: true }),
    name: ph.String({ required: true }),
  },
});

export const KnowledgeNoteLocalState = ph.object("KnowledgeNoteLocalState", {
  fields: {
    lastViewedAt: ph.DateTime(),
    personalTags: ph.list(ph.ref(PersonalTag, { required: true }), {
      required: true,
    }),
  },
});

export const SetTitleInput = ph.input("SetTitleInput", {
  fields: {
    title: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetDescriptionInput = ph.input("SetDescriptionInput", {
  fields: {
    description: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetNoteTypeInput = ph.input("SetNoteTypeInput", {
  fields: {
    noteType: ph.ref(NoteType, { required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetContentInput = ph.input("SetContentInput", {
  fields: {
    content: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const PatchContentInput = ph.input("PatchContentInput", {
  fields: {
    offset: ph.Int({ required: true }),
    removeCount: ph.Int({ required: true }),
    insert: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetMetadataFieldInput = ph.input("SetMetadataFieldInput", {
  fields: {
    field: ph.String({ required: true }),
    value: ph.String(),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetMetadataListFieldInput = ph.input("SetMetadataListFieldInput", {
  fields: {
    field: ph.String({ required: true }),
    values: ph.list(ph.String({ required: true }), { required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const SetProvenanceInput = ph.input("SetProvenanceInput", {
  fields: {
    author: ph.String({ required: true }),
    sourceOrigin: ph.ref(SourceOrigin, { required: true }),
    sessionId: ph.String(),
    createdAt: ph.DateTime({ required: true }),
  },
});

export const AddLinkInput = ph.input("AddLinkInput", {
  fields: {
    id: ph.OID({ required: true }),
    targetDocumentId: ph.String({ required: true }),
    targetTitle: ph.String(),
    linkType: ph.ref(LinkType, { required: true }),
  },
});

export const RemoveLinkInput = ph.input("RemoveLinkInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const UpdateLinkTypeInput = ph.input("UpdateLinkTypeInput", {
  fields: {
    id: ph.OID({ required: true }),
    linkType: ph.ref(LinkType, { required: true }),
  },
});

export const AddTopicInput = ph.input("AddTopicInput", {
  fields: {
    id: ph.OID({ required: true }),
    name: ph.String({ required: true }),
    topicDocumentId: ph.String(),
  },
});

export const RemoveTopicInput = ph.input("RemoveTopicInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const SubmitForReviewInput = ph.input("SubmitForReviewInput", {
  fields: {
    id: ph.OID({ required: true }),
    actor: ph.String({ required: true }),
    timestamp: ph.DateTime({ required: true }),
    comment: ph.String(),
  },
});

export const ApproveNoteInput = ph.input("ApproveNoteInput", {
  fields: {
    id: ph.OID({ required: true }),
    actor: ph.String({ required: true }),
    timestamp: ph.DateTime({ required: true }),
    comment: ph.String(),
  },
});

export const RejectNoteInput = ph.input("RejectNoteInput", {
  fields: {
    id: ph.OID({ required: true }),
    actor: ph.String({ required: true }),
    timestamp: ph.DateTime({ required: true }),
    comment: ph.String({ required: true }),
  },
});

export const ArchiveNoteInput = ph.input("ArchiveNoteInput", {
  fields: {
    id: ph.OID({ required: true }),
    actor: ph.String({ required: true }),
    timestamp: ph.DateTime({ required: true }),
    comment: ph.String({ required: true }),
  },
});

export const RestoreNoteInput = ph.input("RestoreNoteInput", {
  fields: {
    id: ph.OID({ required: true }),
    actor: ph.String({ required: true }),
    timestamp: ph.DateTime({ required: true }),
    comment: ph.String(),
  },
});

export const SetLastViewedInput = ph.input("SetLastViewedInput", {
  fields: { lastViewedAt: ph.DateTime({ required: true }) },
});

export const knowledgeNoteModel = defineDocumentModel({
  id: "bai/knowledge-note",
  name: "KnowledgeNote",
  description:
    "Atomic knowledge note — the building block of team-wide institutional memory. Notes have typed content, structured links, lifecycle states, and provenance tracking.",
  extension: "",
  version: 2,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: KnowledgeNoteState,
      initialValue: {
        title: null,
        description: null,
        noteType: null,
        content: null,
        status: "DRAFT",
        provenance: null,
        links: [],
        topics: [],
        scope: null,
        confidence: null,
        severity: null,
        editor: null,
        models: [],
        hooksUsed: [],
        dispatchTargets: [],
        modelId: null,
        modules: [],
        version: null,
        filePath: null,
        computes: null,
        inputs: [],
        outputs: [],
        consumedBy: [],
        context: null,
        alternatives: [],
        consequences: [],
        decisionStatus: null,
        model: null,
        sourceType: null,
        targetType: null,
        relationType: null,
        cardinality: null,
        errorMessage: null,
        rootCause: null,
        correctPattern: null,
        lifecycleEvents: [],
        updatedAt: null,
      },
    },
    local: {
      schema: KnowledgeNoteLocalState,
      initialValue: {
        lastViewedAt: null,
        personalTags: [],
      },
    },
  },
});
