export type ErrorCode =
  | "DUPLICATE_GOAL_ID"
  | "GOAL_NOT_FOUND"
  | "INVALID_PARENT";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DuplicateGoalIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_GOAL_ID" as ErrorCode;
  constructor(message = "DuplicateGoalIdError") {
    super(message);
  }
}

export class GoalNotFoundError extends Error implements ReducerError {
  errorCode = "GOAL_NOT_FOUND" as ErrorCode;
  constructor(message = "GoalNotFoundError") {
    super(message);
  }
}

export class InvalidParentError extends Error implements ReducerError {
  errorCode = "INVALID_PARENT" as ErrorCode;
  constructor(message = "InvalidParentError") {
    super(message);
  }
}

export const errors = {
  CreateGoal: { DuplicateGoalIdError, GoalNotFoundError },

  UpdateGoalDescription: { GoalNotFoundError },

  DeleteGoal: { GoalNotFoundError },

  Reorder: { GoalNotFoundError, InvalidParentError },
};
