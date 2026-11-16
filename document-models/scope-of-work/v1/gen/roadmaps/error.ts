export type ErrorCode = "ROADMAP_ALREADY_EXISTS";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class RoadmapAlreadyExistsError extends Error implements ReducerError {
  errorCode = "ROADMAP_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "RoadmapAlreadyExistsError") {
    super(message);
  }
}

export const errors = {
  AddRoadmap: { RoadmapAlreadyExistsError },
};
