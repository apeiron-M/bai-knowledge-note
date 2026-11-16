export type ErrorCode =
  | "DUPLICATE_TASK_ID"
  | "TASK_NOT_FOUND"
  | "TASK_ALREADY_ASSIGNED"
  | "INVALID_TASK_STATUS";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DuplicateTaskIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_TASK_ID" as ErrorCode;
  constructor(message = "DuplicateTaskIdError") {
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

export class InvalidTaskStatusError extends Error implements ReducerError {
  errorCode = "INVALID_TASK_STATUS" as ErrorCode;
  constructor(message = "InvalidTaskStatusError") {
    super(message);
  }
}

export const errors = {
  AddTask: { DuplicateTaskIdError },

  AssignTask: { TaskNotFoundError, TaskAlreadyAssignedError },

  AdvancePhase: { TaskNotFoundError },

  CompleteTask: { TaskNotFoundError },

  FailTask: { TaskNotFoundError },

  BlockTask: { TaskNotFoundError },

  UnblockTask: { TaskNotFoundError, InvalidTaskStatusError },
};
