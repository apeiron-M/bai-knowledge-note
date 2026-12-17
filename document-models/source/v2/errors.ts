/**
 * The operation errors of version 2 of bai/source.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const InvalidSourceStatusTransitionError = ph.error(
  "InvalidSourceStatusTransitionError",
  {
    code: "INVALID_SOURCE_STATUS_TRANSITION",
    description:
      "Lifecycle is INBOX → EXTRACTING → EXTRACTED → ARCHIVED (with EXTRACTING→INBOX, EXTRACTED→EXTRACTING and ARCHIVED→INBOX as the only ways back)",
  },
);

export const InvalidExtractionStatsError = ph.error(
  "InvalidExtractionStatsError",
  {
    code: "INVALID_EXTRACTION_STATS",
    description: "Counts must be non-negative and skipRate a fraction in 0..1",
  },
);

export const ExtractionStatsMismatchError = ph.error(
  "ExtractionStatsMismatchError",
  {
    code: "EXTRACTION_STATS_MISMATCH",
    description:
      "claimCount must equal the number of extractedClaims already on the source",
  },
);

export const ClaimNotFoundError = ph.error("ClaimNotFoundError", {
  code: "CLAIM_NOT_FOUND",
  description:
    "The claim reference is not listed in this source's extractedClaims",
});

export const OriginalAlreadyAttachedError = ph.error(
  "OriginalAlreadyAttachedError",
  {
    code: "ORIGINAL_ALREADY_ATTACHED",
    description: "The source already has a different original file attached.",
  },
);

export const DuplicateAttachmentIdError = ph.error(
  "DuplicateAttachmentIdError",
  {
    code: "DUPLICATE_ATTACHMENT_ID",
    description: "An attachment with this id is already on the source",
  },
);

export const AttachmentNotFoundError = ph.error("AttachmentNotFoundError", {
  code: "ATTACHMENT_NOT_FOUND",
  description: "No attachment with this id is on the source",
});
