export type ErrorCode =
  | "DUPLICATE_CORE_IDEA"
  | "CORE_IDEA_NOT_FOUND"
  | "TENSION_NOT_FOUND"
  | "DUPLICATE_CHILD_MOC"
  | "INVALID_METADATA_FIELD";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DuplicateCoreIdeaError extends Error implements ReducerError {
  errorCode = "DUPLICATE_CORE_IDEA" as ErrorCode;
  constructor(message = "DuplicateCoreIdeaError") {
    super(message);
  }
}

export class CoreIdeaNotFoundError extends Error implements ReducerError {
  errorCode = "CORE_IDEA_NOT_FOUND" as ErrorCode;
  constructor(message = "CoreIdeaNotFoundError") {
    super(message);
  }
}

export class TensionNotFoundError extends Error implements ReducerError {
  errorCode = "TENSION_NOT_FOUND" as ErrorCode;
  constructor(message = "TensionNotFoundError") {
    super(message);
  }
}

export class DuplicateChildMocError extends Error implements ReducerError {
  errorCode = "DUPLICATE_CHILD_MOC" as ErrorCode;
  constructor(message = "DuplicateChildMocError") {
    super(message);
  }
}

export class InvalidMetadataFieldError extends Error implements ReducerError {
  errorCode = "INVALID_METADATA_FIELD" as ErrorCode;
  constructor(message = "InvalidMetadataFieldError") {
    super(message);
  }
}

export const errors = {
  AddCoreIdea: { DuplicateCoreIdeaError },

  UpdateCoreIdea: { CoreIdeaNotFoundError },

  RemoveCoreIdea: { CoreIdeaNotFoundError },

  RemoveTension: { TensionNotFoundError },

  AddChildMoc: { DuplicateChildMocError },

  SetMetadataField: { InvalidMetadataFieldError },
};
