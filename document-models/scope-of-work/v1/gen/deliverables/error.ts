export type ErrorCode =
  | "DELIVERABLE_ALREADY_EXISTS"
  | "INVALID_PROGRESS"
  | "DELIVERABLE_CLOSED"
  | "KEY_RESULT_ALREADY_EXISTS"
  | "INVALID_BUDGET_ANCHOR"
  | "DELIVERABLE_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DeliverableAlreadyExistsError
  extends Error
  implements ReducerError
{
  errorCode = "DELIVERABLE_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "DeliverableAlreadyExistsError") {
    super(message);
  }
}

export class InvalidProgressError extends Error implements ReducerError {
  errorCode = "INVALID_PROGRESS" as ErrorCode;
  constructor(message = "InvalidProgressError") {
    super(message);
  }
}

export class DeliverableClosedError extends Error implements ReducerError {
  errorCode = "DELIVERABLE_CLOSED" as ErrorCode;
  constructor(message = "DeliverableClosedError") {
    super(message);
  }
}

export class KeyResultAlreadyExistsError extends Error implements ReducerError {
  errorCode = "KEY_RESULT_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "KeyResultAlreadyExistsError") {
    super(message);
  }
}

export class InvalidBudgetAnchorError extends Error implements ReducerError {
  errorCode = "INVALID_BUDGET_ANCHOR" as ErrorCode;
  constructor(message = "InvalidBudgetAnchorError") {
    super(message);
  }
}

export class DeliverableNotFoundError extends Error implements ReducerError {
  errorCode = "DELIVERABLE_NOT_FOUND" as ErrorCode;
  constructor(message = "DeliverableNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddDeliverable: { DeliverableAlreadyExistsError },

  SetDeliverableProgress: { InvalidProgressError, DeliverableClosedError },

  AddKeyResult: { KeyResultAlreadyExistsError },

  SetDeliverableBudgetAnchorProject: { InvalidBudgetAnchorError },

  LinkDeliverableGoal: { DeliverableNotFoundError },
};
