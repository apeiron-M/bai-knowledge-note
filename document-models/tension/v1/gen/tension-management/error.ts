export type ErrorCode = "TENSION_ALREADY_RESOLVED";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class TensionAlreadyResolvedError extends Error implements ReducerError {
  errorCode = "TENSION_ALREADY_RESOLVED" as ErrorCode;
  constructor(message = "TensionAlreadyResolvedError") {
    super(message);
  }
}

export const errors = {
  ResolveTension: { TensionAlreadyResolvedError },

  DissolveTension: { TensionAlreadyResolvedError },
};
