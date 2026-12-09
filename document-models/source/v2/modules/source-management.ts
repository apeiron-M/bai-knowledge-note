/**
 * The Source source-management operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddAttachmentInput,
  AddExtractedClaimInput,
  AttachOriginalFileInput,
  IngestSourceInput,
  RecordExtractionStatsInput,
  RemoveAttachmentInput,
  RemoveExtractedClaimInput,
  SetSourceStatusInput,
  sourceModel,
} from "../definition.js";
import type { SourceStatus } from "../schema.js";

// Lifecycle: INBOX → EXTRACTING → EXTRACTED → ARCHIVED. The only ways back are
// EXTRACTING → INBOX (un-queue), EXTRACTED → EXTRACTING (re-extract) and
// ARCHIVED → INBOX (restore). Setting the current status again is a no-op.
const ALLOWED_TRANSITIONS: Record<SourceStatus, readonly SourceStatus[]> = {
  INBOX: ["EXTRACTING", "ARCHIVED"],
  EXTRACTING: ["EXTRACTED", "INBOX", "ARCHIVED"],
  EXTRACTED: ["ARCHIVED", "EXTRACTING"],
  ARCHIVED: ["INBOX"],
};

export const sourceSourceManagement = sourceModel.module("source-management", {
  description: "Source lifecycle and extraction tracking",
  operations: (scopes) => ({
    ingestSource: scopes.global({
      description: "Add new source material",
      input: IngestSourceInput,
      reduce(state, _input, { action }) {
        state.title = action.input.title;
        state.content = action.input.content;
        state.sourceType = action.input.sourceType;
        state.description = action.input.description || null;
        state.status = "INBOX";
        state.createdAt = action.input.createdAt;
        state.createdBy = action.input.createdBy || null;
        // Provenance is built when ANY of its fields is given — method/tool
        // alone used to be discarded silently.
        const { url, author, publishedAt, method, tool } = action.input;
        if (url || author || publishedAt || method || tool) {
          state.provenance = {
            url: url || null,
            author: author || null,
            publishedAt: publishedAt || null,
            method: method || null,
            tool: tool || null,
          };
        }
      },
    }),
    setSourceStatus: scopes.global({
      description: "Transition source status",
      input: SetSourceStatusInput,
      errors: {
        InvalidSourceStatusTransitionError: {
          code: "INVALID_SOURCE_STATUS_TRANSITION",
          description:
            "Lifecycle is INBOX → EXTRACTING → EXTRACTED → ARCHIVED (with EXTRACTING→INBOX, EXTRACTED→EXTRACTING and ARCHIVED→INBOX as the only ways back)",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidSourceStatusTransitionError } },
      ) {
        const from: SourceStatus = state.status || "INBOX";
        const to = action.input.status;
        if (from === to) return;
        if (!ALLOWED_TRANSITIONS[from].includes(to)) {
          throw new InvalidSourceStatusTransitionError(
            `A source cannot move from ${from} to ${to}`,
          );
        }
        state.status = to;
      },
    }),
    addExtractedClaim: scopes.global({
      description:
        "Record that a knowledge note was extracted from this source. Idempotent on claimRef: re-adding a listed claim is a no-op.",
      input: AddExtractedClaimInput,
      reduce(state, _input, { action }) {
        // Idempotent on claimRef: a claim is listed once, however many times an
        // extraction, a sync or a retry asserts it. Re-adding is a no-op, not an
        // error, so pipelines can assert membership without reading state first.
        if (state.extractedClaims.includes(action.input.claimRef)) {
          return;
        }
        state.extractedClaims.push(action.input.claimRef);
      },
    }),
    recordExtractionStats: scopes.global({
      description: "Record extraction statistics",
      input: RecordExtractionStatsInput,
      errors: {
        InvalidExtractionStatsError: {
          code: "INVALID_EXTRACTION_STATS",
          description:
            "Counts must be non-negative and skipRate a fraction in 0..1",
        },
        ExtractionStatsMismatchError: {
          code: "EXTRACTION_STATS_MISMATCH",
          description:
            "claimCount must equal the number of extractedClaims already on the source",
        },
      },
      reduce(
        state,
        _input,
        {
          action,
          errors: { ExtractionStatsMismatchError, InvalidExtractionStatsError },
        },
      ) {
        const { claimCount, skippedCount, skipRate } = action.input;
        if (
          claimCount < 0 ||
          skippedCount < 0 ||
          skipRate < 0 ||
          skipRate > 1
        ) {
          throw new InvalidExtractionStatsError(
            "claimCount and skippedCount must be >= 0 and skipRate within 0..1",
          );
        }
        // The close-out invariant: the count the source reports must be the
        // number of claims it actually lists. Add the claims first.
        if (claimCount !== state.extractedClaims.length) {
          throw new ExtractionStatsMismatchError(
            `claimCount ${claimCount} does not match the ${state.extractedClaims.length} extracted claims on this source; add the claims first`,
          );
        }
        state.extractionStats = {
          claimCount,
          skippedCount,
          skipRate,
          extractedAt: action.input.extractedAt,
          extractedBy: action.input.extractedBy || null,
        };
      },
    }),
    removeExtractedClaim: scopes.global({
      description:
        "Remove a claim reference from extractedClaims — every occurrence, so it also repairs lists that grew duplicates before ADD_EXTRACTED_CLAIM became idempotent. Fails with CLAIM_NOT_FOUND when the ref is not listed.",
      input: RemoveExtractedClaimInput,
      errors: {
        ClaimNotFoundError: {
          code: "CLAIM_NOT_FOUND",
          description:
            "The claim reference is not listed in this source's extractedClaims",
        },
      },
      reduce(state, _input, { action, errors: { ClaimNotFoundError } }) {
        if (!state.extractedClaims.includes(action.input.claimRef)) {
          throw new ClaimNotFoundError(
            `Claim ${action.input.claimRef} is not listed on this source`,
          );
        }
        // Every occurrence: this also repairs lists that grew duplicates before
        // ADD_EXTRACTED_CLAIM became idempotent.
        state.extractedClaims = state.extractedClaims.filter(
          (ref) => ref !== action.input.claimRef,
        );
      },
    }),
    attachOriginalFile: scopes.global({
      description:
        "Records the original file this source was converted from, as an attachment ref.",
      input: AttachOriginalFileInput,
      errors: {
        OriginalAlreadyAttachedError: {
          code: "ORIGINAL_ALREADY_ATTACHED",
          description:
            "The source already has a different original file attached.",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { OriginalAlreadyAttachedError } },
      ) {
        if (
          state.originalFile &&
          state.originalFile !== action.input.originalFile
        ) {
          throw new OriginalAlreadyAttachedError(
            "This source already has an original file; attach it again only with the same ref",
          );
        }
        state.originalFile = action.input.originalFile;
        state.originalFileName = action.input.originalFileName || null;
        state.originalMimeType = action.input.originalMimeType || null;
        state.originalSizeBytes = action.input.originalSizeBytes ?? null;
        state.originalAttachedAt = action.input.attachedAt;
        state.convertedBy = action.input.convertedBy || null;
      },
    }),
    addAttachment: scopes.global({
      description:
        "Claim a content-addressed attachment the content refers to (a figure, a formula image, a table, a page, a clip). Idempotent per id.",
      input: AddAttachmentInput,
      errors: {
        DuplicateAttachmentIdError: {
          code: "DUPLICATE_ATTACHMENT_ID",
          description: "An attachment with this id is already on the source",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { DuplicateAttachmentIdError } },
      ) {
        if (
          state.attachments.some(
            (attachment) => attachment.id === action.input.id,
          )
        ) {
          throw new DuplicateAttachmentIdError(
            `Attachment ${action.input.id} is already on this source`,
          );
        }
        state.attachments.push({
          id: action.input.id,
          ref: action.input.ref,
          mimeType: action.input.mimeType,
          fileName: action.input.fileName || null,
          sizeBytes: action.input.sizeBytes ?? null,
          role: action.input.role || null,
          page: action.input.page ?? null,
          alt: action.input.alt || null,
          width: action.input.width ?? null,
          height: action.input.height ?? null,
          attachedAt: action.input.attachedAt,
        });
      },
    }),
    removeAttachment: scopes.global({
      description:
        "Drop an attachment from the source; the bytes stay in the store until nothing references them.",
      input: RemoveAttachmentInput,
      errors: {
        AttachmentNotFoundError: {
          code: "ATTACHMENT_NOT_FOUND",
          description: "No attachment with this id is on the source",
        },
      },
      reduce(state, _input, { action, errors: { AttachmentNotFoundError } }) {
        const index = state.attachments.findIndex(
          (attachment) => attachment.id === action.input.id,
        );
        if (index === -1) {
          throw new AttachmentNotFoundError(
            `No attachment ${action.input.id} on this source`,
          );
        }
        state.attachments.splice(index, 1);
      },
    }),
  }),
});
