export type ErrorCode = "PROVENANCE_CREATED_AT_IMMUTABLE";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class ProvenanceCreatedAtImmutableError
  extends Error
  implements ReducerError
{
  errorCode = "PROVENANCE_CREATED_AT_IMMUTABLE" as ErrorCode;
  constructor(message = "ProvenanceCreatedAtImmutableError") {
    super(message);
  }
}

export const errors = {
  SetProvenance: { ProvenanceCreatedAtImmutableError },
};
