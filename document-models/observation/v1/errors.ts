/**
 * The operation errors of version 1 of bai/observation.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const InvalidObservationTransitionError = ph.error(
  "InvalidObservationTransitionError",
  { code: "INVALID_OBSERVATION_TRANSITION" },
);
