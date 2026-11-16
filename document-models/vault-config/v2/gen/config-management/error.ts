export type ErrorCode =
  | "INVALID_DIMENSION_VALUE"
  | "INVALID_PIPELINE_CONFIG"
  | "INVALID_THRESHOLD";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class InvalidDimensionValueError extends Error implements ReducerError {
  errorCode = "INVALID_DIMENSION_VALUE" as ErrorCode;
  constructor(message = "InvalidDimensionValueError") {
    super(message);
  }
}

export class InvalidPipelineConfigError extends Error implements ReducerError {
  errorCode = "INVALID_PIPELINE_CONFIG" as ErrorCode;
  constructor(message = "InvalidPipelineConfigError") {
    super(message);
  }
}

export class InvalidThresholdError extends Error implements ReducerError {
  errorCode = "INVALID_THRESHOLD" as ErrorCode;
  constructor(message = "InvalidThresholdError") {
    super(message);
  }
}

export const errors = {
  UpdateDimension: { InvalidDimensionValueError },

  UpdatePipelineConfig: { InvalidPipelineConfigError },

  UpdateMaintenanceThreshold: { InvalidThresholdError },
};
