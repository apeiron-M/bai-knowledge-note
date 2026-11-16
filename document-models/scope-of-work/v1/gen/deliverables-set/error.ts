export type ErrorCode = "SET_DELIVERABLE_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class SetDeliverableNotFoundError extends Error implements ReducerError {
  errorCode = "SET_DELIVERABLE_NOT_FOUND" as ErrorCode;
  constructor(message = "SetDeliverableNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddDeliverableInSet: { SetDeliverableNotFoundError },
};
