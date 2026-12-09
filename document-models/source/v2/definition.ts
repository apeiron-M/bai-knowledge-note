/**
 * Version 2 of the Source document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const SourceType = ph.enum("SourceType", {
  values: [
    "ARTICLE",
    "PAPER",
    "BOOK_CHAPTER",
    "TRANSCRIPT",
    "DOCUMENTATION",
    "CONVERSATION",
    "WEB_PAGE",
    "MANUAL_ENTRY",
  ],
});

export const SourceStatus = ph.enum("SourceStatus", {
  values: ["INBOX", "EXTRACTING", "EXTRACTED", "ARCHIVED"],
});

export const SourceProvenance = ph.object("SourceProvenance", {
  fields: {
    url: ph.String(),
    author: ph.String(),
    publishedAt: ph.DateTime(),
    method: ph.String(),
    tool: ph.String(),
  },
});

export const ExtractionStats = ph.object("ExtractionStats", {
  fields: {
    claimCount: ph.Int({ required: true }),
    skippedCount: ph.Int({ required: true }),
    skipRate: ph.Float({ required: true }),
    extractedAt: ph.DateTime(),
    extractedBy: ph.String(),
  },
});

export const SourceAttachment = ph.object("SourceAttachment", {
  fields: {
    id: ph.OID({ required: true }),
    ref: ph.AttachmentRef({ required: true }),
    mimeType: ph.String({ required: true }),
    fileName: ph.String(),
    sizeBytes: ph.Int(),
    role: ph.String(),
    page: ph.Int(),
    alt: ph.String(),
    width: ph.Int(),
    height: ph.Int(),
    attachedAt: ph.DateTime({ required: true }),
  },
});

export const SourceState = ph.object("SourceState", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    content: ph.String(),
    sourceType: ph.ref(SourceType),
    status: ph.ref(SourceStatus),
    provenance: ph.ref(SourceProvenance),
    extractedClaims: ph.list(ph.String({ required: true }), { required: true }),
    extractionStats: ph.ref(ExtractionStats),
    attachments: ph.list(ph.ref(SourceAttachment, { required: true }), {
      required: true,
    }),
    originalFile: ph.AttachmentRef(),
    originalFileName: ph.String(),
    originalMimeType: ph.String(),
    originalSizeBytes: ph.Int(),
    originalAttachedAt: ph.DateTime(),
    convertedBy: ph.String(),
    createdAt: ph.DateTime(),
    createdBy: ph.String(),
  },
});

export const IngestSourceInput = ph.input("IngestSourceInput", {
  fields: {
    title: ph.String({ required: true }),
    content: ph.String({ required: true }),
    sourceType: ph.ref(SourceType, { required: true }),
    description: ph.String(),
    url: ph.String(),
    author: ph.String(),
    publishedAt: ph.DateTime(),
    method: ph.String(),
    tool: ph.String(),
    createdAt: ph.DateTime({ required: true }),
    createdBy: ph.String(),
  },
});

export const SetSourceStatusInput = ph.input("SetSourceStatusInput", {
  fields: { status: ph.ref(SourceStatus, { required: true }) },
});

export const AddExtractedClaimInput = ph.input("AddExtractedClaimInput", {
  fields: { claimRef: ph.String({ required: true }) },
});

export const RecordExtractionStatsInput = ph.input(
  "RecordExtractionStatsInput",
  {
    fields: {
      claimCount: ph.Int({ required: true }),
      skippedCount: ph.Int({ required: true }),
      skipRate: ph.Float({ required: true }),
      extractedAt: ph.DateTime({ required: true }),
      extractedBy: ph.String(),
    },
  },
);

export const RemoveExtractedClaimInput = ph.input("RemoveExtractedClaimInput", {
  fields: { claimRef: ph.String({ required: true }) },
});

export const AttachOriginalFileInput = ph.input("AttachOriginalFileInput", {
  fields: {
    originalFile: ph.AttachmentRef({ required: true }),
    originalFileName: ph.String(),
    originalMimeType: ph.String(),
    originalSizeBytes: ph.Int(),
    convertedBy: ph.String(),
    attachedAt: ph.DateTime({ required: true }),
  },
});

export const AddAttachmentInput = ph.input("AddAttachmentInput", {
  fields: {
    id: ph.OID({ required: true }),
    ref: ph.AttachmentRef({ required: true }),
    mimeType: ph.String({ required: true }),
    fileName: ph.String(),
    sizeBytes: ph.Int(),
    role: ph.String(),
    page: ph.Int(),
    alt: ph.String(),
    width: ph.Int(),
    height: ph.Int(),
    attachedAt: ph.DateTime({ required: true }),
  },
});

export const RemoveAttachmentInput = ph.input("RemoveAttachmentInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const sourceModel = defineDocumentModel({
  id: "bai/source",
  name: "Source",
  description:
    "Ingested source material — articles, papers, transcripts, and other content that feeds the knowledge extraction pipeline.",
  extension: "",
  version: 2,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: SourceState,
      initialValue: {
        title: null,
        description: null,
        content: null,
        sourceType: null,
        status: "INBOX",
        provenance: null,
        extractedClaims: [],
        extractionStats: null,
        createdAt: null,
        createdBy: null,
        originalFile: null,
        originalFileName: null,
        originalMimeType: null,
        originalSizeBytes: null,
        originalAttachedAt: null,
        convertedBy: null,
        attachments: [],
      },
    },
  },
});
