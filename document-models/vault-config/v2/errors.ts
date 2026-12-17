/**
 * The operation errors of version 2 of bai/vault-config.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const InvalidDimensionValueError = ph.error(
  "InvalidDimensionValueError",
  {
    code: "INVALID_DIMENSION_VALUE",
    description: "Position must be 1..5 and confidence 0..1",
  },
);

export const InvalidPipelineConfigError = ph.error(
  "InvalidPipelineConfigError",
  {
    code: "INVALID_PIPELINE_CONFIG",
    description: "extractionSelectivity must be a fraction in 0..1",
  },
);

export const InvalidThresholdError = ph.error("InvalidThresholdError", {
  code: "INVALID_THRESHOLD",
  description: "A maintenance threshold cannot be negative",
});
