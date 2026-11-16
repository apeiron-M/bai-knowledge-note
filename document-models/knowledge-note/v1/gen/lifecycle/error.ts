export type ErrorCode = "INVALID_STATUS_TRANSITION" | "SELF_APPROVAL";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class InvalidStatusTransitionError
  extends Error
  implements ReducerError
{
  errorCode = "INVALID_STATUS_TRANSITION" as ErrorCode;
  constructor(message = "InvalidStatusTransitionError") {
    super(message);
  }
}

export class SelfApprovalError extends Error implements ReducerError {
  errorCode = "SELF_APPROVAL" as ErrorCode;
  constructor(message = "SelfApprovalError") {
    super(message);
  }
}

export const errors = {
  SubmitForReview: { InvalidStatusTransitionError },

  ApproveNote: { InvalidStatusTransitionError, SelfApprovalError },

  RejectNote: { InvalidStatusTransitionError },

  ArchiveNote: { InvalidStatusTransitionError },

  RestoreNote: { InvalidStatusTransitionError },
};
