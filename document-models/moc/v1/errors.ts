/**
 * The operation errors of version 1 of bai/moc.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const DuplicateCoreIdeaError = ph.error("DuplicateCoreIdeaError", {
  code: "DUPLICATE_CORE_IDEA",
  description: "This note is already in Core Ideas",
});

export const CoreIdeaNotFoundError = ph.error("CoreIdeaNotFoundError", {
  code: "CORE_IDEA_NOT_FOUND",
  description: "Core idea not found",
});

export const TensionNotFoundError = ph.error("TensionNotFoundError", {
  code: "TENSION_NOT_FOUND",
  description: "Tension not found",
});

export const DuplicateChildMocError = ph.error("DuplicateChildMocError", {
  code: "DUPLICATE_CHILD_MOC",
  description: "This child MOC is already linked",
});

export const InvalidMetadataFieldError = ph.error("InvalidMetadataFieldError", {
  code: "INVALID_METADATA_FIELD",
  description:
    "The supplied field name is not a recognized string metadata field.",
});
