export type ErrorCode = "INVALID_OBSERVATION_TRANSITION";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class InvalidObservationTransitionError
  extends Error
  implements ReducerError
{
  errorCode = "INVALID_OBSERVATION_TRANSITION" as ErrorCode;
  constructor(message = "InvalidObservationTransitionError") {
    super(message);
  }
}

export const errors = {
  PromoteObservation: { InvalidObservationTransitionError },

  ImplementObservation: { InvalidObservationTransitionError },

  ArchiveObservation: { InvalidObservationTransitionError },
};
