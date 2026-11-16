export type ErrorCode =
  | "GOAL_NOT_FOUND"
  | "MISSING_BLOCK_REASON"
  | "DEPENDENCY_NOT_FOUND"
  | "INVALID_DEPENDENCY";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class GoalNotFoundError extends Error implements ReducerError {
  errorCode = "GOAL_NOT_FOUND" as ErrorCode;
  constructor(message = "GoalNotFoundError") {
    super(message);
  }
}

export class MissingBlockReasonError extends Error implements ReducerError {
  errorCode = "MISSING_BLOCK_REASON" as ErrorCode;
  constructor(message = "MissingBlockReasonError") {
    super(message);
  }
}

export class DependencyNotFoundError extends Error implements ReducerError {
  errorCode = "DEPENDENCY_NOT_FOUND" as ErrorCode;
  constructor(message = "DependencyNotFoundError") {
    super(message);
  }
}

export class InvalidDependencyError extends Error implements ReducerError {
  errorCode = "INVALID_DEPENDENCY" as ErrorCode;
  constructor(message = "InvalidDependencyError") {
    super(message);
  }
}

export const errors = {
  SetGoalStatus: { GoalNotFoundError, MissingBlockReasonError },

  AssignGoal: { GoalNotFoundError },

  SetOutcome: { GoalNotFoundError },

  AddDependencies: {
    GoalNotFoundError,
    DependencyNotFoundError,
    InvalidDependencyError,
  },

  RemoveDependencies: { GoalNotFoundError },
};
