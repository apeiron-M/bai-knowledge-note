/**
 * The Source source-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddExtractedClaimInput,
  IngestSourceInput,
  RecordExtractionStatsInput,
  RemoveExtractedClaimInput,
  SetSourceStatusInput,
  sourceModel,
} from "../definition.js";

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
        if (
          action.input.url ||
          action.input.author ||
          action.input.publishedAt
        ) {
          state.provenance = {
            url: action.input.url || null,
            author: action.input.author || null,
            publishedAt: action.input.publishedAt || null,
            method: action.input.method || null,
            tool: action.input.tool || null,
          };
        }
      },
    }),
    setSourceStatus: scopes.global({
      description: "Transition source status",
      input: SetSourceStatusInput,
      reduce(state, _input, { action }) {
        state.status = action.input.status;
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
      reduce(state, _input, { action }) {
        state.extractionStats = {
          claimCount: action.input.claimCount,
          skippedCount: action.input.skippedCount,
          skipRate: action.input.skipRate,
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
  }),
});
