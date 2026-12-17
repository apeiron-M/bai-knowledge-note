/**
 * The operation errors of version 1 of bai/tension.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const TensionAlreadyResolvedError = ph.error(
  "TensionAlreadyResolvedError",
  {
    code: "TENSION_ALREADY_RESOLVED",
    description: "Tension is not in OPEN status",
  },
);
