/**
 * The operation errors of version 2 of bai/knowledge-note.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const DescriptionTooLongError = ph.error("DescriptionTooLongError", {
  code: "DESCRIPTION_TOO_LONG",
  description: "Description exceeds 200 characters",
});

export const PatchOutOfBoundsError = ph.error("PatchOutOfBoundsError", {
  code: "PATCH_OUT_OF_BOUNDS",
  description: "Offset + removeCount exceeds content length",
});

export const InvalidMetadataFieldError = ph.error("InvalidMetadataFieldError", {
  code: "INVALID_METADATA_FIELD",
  description: "Field name is not a recognized string metadata field",
});

export const InvalidMetadataValueError = ph.error("InvalidMetadataValueError", {
  code: "INVALID_METADATA_VALUE",
  description:
    "confidence, severity and decisionStatus take a closed vocabulary",
});

export const InvalidMetadataListFieldError = ph.error(
  "InvalidMetadataListFieldError",
  {
    code: "INVALID_METADATA_LIST_FIELD",
    description: "Field name is not a recognized list metadata field",
  },
);

export const InvalidStatusTransitionError = ph.error(
  "InvalidStatusTransitionError",
  {
    code: "INVALID_STATUS_TRANSITION",
    description: "Current status doesn't allow this transition",
  },
);

export const SelfApprovalError = ph.error("SelfApprovalError", {
  code: "SELF_APPROVAL",
  description: "Actor cannot approve their own note",
});

export const DuplicateLinkIdError = ph.error("DuplicateLinkIdError", {
  code: "DUPLICATE_LINK_ID",
  description: "A link with this OID already exists",
});

export const LinkNotFoundError = ph.error("LinkNotFoundError", {
  code: "LINK_NOT_FOUND",
  description: "No link with this OID",
});

export const DuplicateTopicError = ph.error("DuplicateTopicError", {
  code: "DUPLICATE_TOPIC",
  description: "A topic with this name already exists on this note",
});

export const TopicNotFoundError = ph.error("TopicNotFoundError", {
  code: "TOPIC_NOT_FOUND",
  description: "No topic with this OID",
});

export const ProvenanceCreatedAtImmutableError = ph.error(
  "ProvenanceCreatedAtImmutableError",
  {
    code: "PROVENANCE_CREATED_AT_IMMUTABLE",
    description:
      "provenance.createdAt cannot change once set; author and sourceOrigin can",
  },
);
