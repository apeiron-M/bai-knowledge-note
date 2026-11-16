export type ErrorCode =
  | "INVALID_SOURCE_STATUS_TRANSITION"
  | "INVALID_EXTRACTION_STATS"
  | "EXTRACTION_STATS_MISMATCH"
  | "CLAIM_NOT_FOUND"
  | "ORIGINAL_ALREADY_ATTACHED"
  | "DUPLICATE_ATTACHMENT_ID"
  | "ATTACHMENT_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class InvalidSourceStatusTransitionError
  extends Error
  implements ReducerError
{
  errorCode = "INVALID_SOURCE_STATUS_TRANSITION" as ErrorCode;
  constructor(message = "InvalidSourceStatusTransitionError") {
    super(message);
  }
}

export class InvalidExtractionStatsError extends Error implements ReducerError {
  errorCode = "INVALID_EXTRACTION_STATS" as ErrorCode;
  constructor(message = "InvalidExtractionStatsError") {
    super(message);
  }
}

export class ExtractionStatsMismatchError
  extends Error
  implements ReducerError
{
  errorCode = "EXTRACTION_STATS_MISMATCH" as ErrorCode;
  constructor(message = "ExtractionStatsMismatchError") {
    super(message);
  }
}

export class ClaimNotFoundError extends Error implements ReducerError {
  errorCode = "CLAIM_NOT_FOUND" as ErrorCode;
  constructor(message = "ClaimNotFoundError") {
    super(message);
  }
}

export class OriginalAlreadyAttachedError
  extends Error
  implements ReducerError
{
  errorCode = "ORIGINAL_ALREADY_ATTACHED" as ErrorCode;
  constructor(message = "OriginalAlreadyAttachedError") {
    super(message);
  }
}

export class DuplicateAttachmentIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_ATTACHMENT_ID" as ErrorCode;
  constructor(message = "DuplicateAttachmentIdError") {
    super(message);
  }
}

export class AttachmentNotFoundError extends Error implements ReducerError {
  errorCode = "ATTACHMENT_NOT_FOUND" as ErrorCode;
  constructor(message = "AttachmentNotFoundError") {
    super(message);
  }
}

export const errors = {
  SetSourceStatus: { InvalidSourceStatusTransitionError },

  RecordExtractionStats: {
    InvalidExtractionStatsError,
    ExtractionStatsMismatchError,
  },

  RemoveExtractedClaim: { ClaimNotFoundError },

  AttachOriginalFile: { OriginalAlreadyAttachedError },

  AddAttachment: { DuplicateAttachmentIdError },

  RemoveAttachment: { AttachmentNotFoundError },
};
