/**
 * The operation errors of version 1 of bai/source.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const ClaimNotFoundError = ph.error("ClaimNotFoundError", {
  code: "CLAIM_NOT_FOUND",
  description:
    "The claim reference is not listed in this source's extractedClaims",
});
