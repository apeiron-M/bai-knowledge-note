export type ErrorCode =
  | "DESCRIPTION_TOO_LONG"
  | "PATCH_OUT_OF_BOUNDS"
  | "INVALID_METADATA_FIELD"
  | "INVALID_METADATA_VALUE"
  | "INVALID_METADATA_LIST_FIELD";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DescriptionTooLongError extends Error implements ReducerError {
  errorCode = "DESCRIPTION_TOO_LONG" as ErrorCode;
  constructor(message = "DescriptionTooLongError") {
    super(message);
  }
}

export class PatchOutOfBoundsError extends Error implements ReducerError {
  errorCode = "PATCH_OUT_OF_BOUNDS" as ErrorCode;
  constructor(message = "PatchOutOfBoundsError") {
    super(message);
  }
}

export class InvalidMetadataFieldError extends Error implements ReducerError {
  errorCode = "INVALID_METADATA_FIELD" as ErrorCode;
  constructor(message = "InvalidMetadataFieldError") {
    super(message);
  }
}

export class InvalidMetadataValueError extends Error implements ReducerError {
  errorCode = "INVALID_METADATA_VALUE" as ErrorCode;
  constructor(message = "InvalidMetadataValueError") {
    super(message);
  }
}

export class InvalidMetadataListFieldError
  extends Error
  implements ReducerError
{
  errorCode = "INVALID_METADATA_LIST_FIELD" as ErrorCode;
  constructor(message = "InvalidMetadataListFieldError") {
    super(message);
  }
}

export const errors = {
  SetDescription: { DescriptionTooLongError },

  PatchContent: { PatchOutOfBoundsError },

  SetMetadataField: { InvalidMetadataFieldError, InvalidMetadataValueError },

  SetMetadataListField: { InvalidMetadataListFieldError },
};
