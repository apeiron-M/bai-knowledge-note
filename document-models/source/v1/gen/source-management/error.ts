export type ErrorCode = "CLAIM_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class ClaimNotFoundError extends Error implements ReducerError {
  errorCode = "CLAIM_NOT_FOUND" as ErrorCode;
  constructor(message = "ClaimNotFoundError") {
    super(message);
  }
}

export const errors = {
  RemoveExtractedClaim: { ClaimNotFoundError },
};
