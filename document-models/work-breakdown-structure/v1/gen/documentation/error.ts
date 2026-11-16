export type ErrorCode =
  | "GOAL_NOT_FOUND"
  | "DUPLICATE_NOTE_ID"
  | "NOTE_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class GoalNotFoundError extends Error implements ReducerError {
  errorCode = "GOAL_NOT_FOUND" as ErrorCode;
  constructor(message = "GoalNotFoundError") {
    super(message);
  }
}

export class DuplicateNoteIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_NOTE_ID" as ErrorCode;
  constructor(message = "DuplicateNoteIdError") {
    super(message);
  }
}

export class NoteNotFoundError extends Error implements ReducerError {
  errorCode = "NOTE_NOT_FOUND" as ErrorCode;
  constructor(message = "NoteNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddNote: { GoalNotFoundError, DuplicateNoteIdError },

  RemoveNote: { GoalNotFoundError, NoteNotFoundError },
};
