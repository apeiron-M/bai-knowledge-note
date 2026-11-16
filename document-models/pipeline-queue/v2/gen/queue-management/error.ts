export type ErrorCode =
  | "DUPLICATE_TASK_ID"
  | "UNKNOWN_TASK_TYPE"
  | "INVALID_PHASE"
  | "TASK_NOT_FOUND"
  | "TASK_ALREADY_ASSIGNED"
  | "TASK_NOT_PENDING"
  | "INVALID_TASK_STATUS"
  | "PHASE_MISMATCH";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DuplicateTaskIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_TASK_ID" as ErrorCode;
  constructor(message = "DuplicateTaskIdError") {
    super(message);
  }
}

export class UnknownTaskTypeError extends Error implements ReducerError {
  errorCode = "UNKNOWN_TASK_TYPE" as ErrorCode;
  constructor(message = "UnknownTaskTypeError") {
    super(message);
  }
}

export class InvalidPhaseError extends Error implements ReducerError {
  errorCode = "INVALID_PHASE" as ErrorCode;
  constructor(message = "InvalidPhaseError") {
    super(message);
  }
}

export class TaskNotFoundError extends Error implements ReducerError {
  errorCode = "TASK_NOT_FOUND" as ErrorCode;
  constructor(message = "TaskNotFoundError") {
    super(message);
  }
}

export class TaskAlreadyAssignedError extends Error implements ReducerError {
  errorCode = "TASK_ALREADY_ASSIGNED" as ErrorCode;
  constructor(message = "TaskAlreadyAssignedError") {
    super(message);
  }
}

export class TaskNotPendingError extends Error implements ReducerError {
  errorCode = "TASK_NOT_PENDING" as ErrorCode;
  constructor(message = "TaskNotPendingError") {
    super(message);
  }
}

export class InvalidTaskStatusError extends Error implements ReducerError {
  errorCode = "INVALID_TASK_STATUS" as ErrorCode;
  constructor(message = "InvalidTaskStatusError") {
    super(message);
  }
}

export class PhaseMismatchError extends Error implements ReducerError {
  errorCode = "PHASE_MISMATCH" as ErrorCode;
  constructor(message = "PhaseMismatchError") {
    super(message);
  }
}

export const errors = {
  AddTask: { DuplicateTaskIdError, UnknownTaskTypeError, InvalidPhaseError },

  AssignTask: {
    TaskNotFoundError,
    TaskAlreadyAssignedError,
    TaskNotPendingError,
  },

  AdvancePhase: {
    TaskNotFoundError,
    InvalidTaskStatusError,
    PhaseMismatchError,
  },

  CompleteTask: { TaskNotFoundError, InvalidTaskStatusError },

  FailTask: { TaskNotFoundError, InvalidTaskStatusError },

  BlockTask: { TaskNotFoundError, InvalidTaskStatusError },

  UnblockTask: { TaskNotFoundError, InvalidTaskStatusError },
};
