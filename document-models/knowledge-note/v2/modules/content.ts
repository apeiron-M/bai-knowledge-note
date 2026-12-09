/**
 * The KnowledgeNote content operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  knowledgeNoteModel,
  PatchContentInput,
  SetContentInput,
  SetDescriptionInput,
  SetMetadataFieldInput,
  SetMetadataListFieldInput,
  SetNoteTypeInput,
  SetTitleInput,
} from "../definition.js";

// Metadata fields with a closed vocabulary. Everything else is free text.
const METADATA_VALUES: Record<string, readonly string[]> = {
  confidence: ["grounded", "established", "speculative"],
  severity: ["critical", "warning", "info"],
  decisionStatus: ["proposed", "accepted", "rejected", "superseded"],
};

export const knowledgeNoteContent = knowledgeNoteModel.module("content", {
  description: "Core note editing",
  operations: (scopes) => ({
    setTitle: scopes.global({
      description: "Set the note title",
      input: SetTitleInput,
      reduce(state, _input, { action }) {
        state.title = action.input.title;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    setDescription: scopes.global({
      description: "Set the note description (max 200 chars)",
      input: SetDescriptionInput,
      errors: {
        DescriptionTooLongError: {
          code: "DESCRIPTION_TOO_LONG",
          description: "Description exceeds 200 characters",
        },
      },
      reduce(state, _input, { action, errors: { DescriptionTooLongError } }) {
        if (action.input.description.length > 200) {
          throw new DescriptionTooLongError(
            "Description exceeds 200 characters",
          );
        }
        state.description = action.input.description;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    setNoteType: scopes.global({
      description: "Set or change the note type",
      input: SetNoteTypeInput,
      reduce(state, _input, { action }) {
        state.noteType = action.input.noteType;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    setContent: scopes.global({
      description: "Replace the markdown content body",
      input: SetContentInput,
      reduce(state, _input, { action }) {
        state.content = action.input.content;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    patchContent: scopes.global({
      description: "Surgical edit to content",
      input: PatchContentInput,
      errors: {
        PatchOutOfBoundsError: {
          code: "PATCH_OUT_OF_BOUNDS",
          description: "Offset + removeCount exceeds content length",
        },
      },
      reduce(state, _input, { action, errors: { PatchOutOfBoundsError } }) {
        const content = state.content || "";
        const { offset, removeCount, insert } = action.input;
        if (offset < 0 || offset + removeCount > content.length) {
          throw new PatchOutOfBoundsError(
            "Offset + removeCount exceeds content length",
          );
        }
        state.content =
          content.slice(0, offset) +
          insert +
          content.slice(offset + removeCount);
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    setMetadataField: scopes.global({
      description: "Set any string metadata field by name",
      input: SetMetadataFieldInput,
      errors: {
        InvalidMetadataFieldError: {
          code: "INVALID_METADATA_FIELD",
          description: "Field name is not a recognized string metadata field",
        },
        InvalidMetadataValueError: {
          code: "INVALID_METADATA_VALUE",
          description:
            "confidence, severity and decisionStatus take a closed vocabulary",
        },
      },
      reduce(
        state,
        _input,
        {
          action,
          errors: { InvalidMetadataFieldError, InvalidMetadataValueError },
        },
      ) {
        const STRING_METADATA_FIELDS = [
          "scope",
          "confidence",
          "severity",
          "editor",
          "modelId",
          "version",
          "filePath",
          "computes",
          "context",
          "decisionStatus",
          "model",
          "sourceType",
          "targetType",
          "relationType",
          "cardinality",
          "errorMessage",
          "rootCause",
          "correctPattern",
        ] as const;
        const { field, value } = action.input;
        const stringField = STRING_METADATA_FIELDS.find((f) => f === field);
        if (!stringField) {
          throw new InvalidMetadataFieldError(
            `"${field}" is not a recognized string metadata field`,
          );
        }
        const allowed = METADATA_VALUES[stringField];
        if (allowed && value && !allowed.includes(value)) {
          throw new InvalidMetadataValueError(
            `"${value}" is not a valid ${stringField}; expected one of ${allowed.join(", ")}`,
          );
        }
        state[stringField] = value || null;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
    setMetadataListField: scopes.global({
      description: "Set any string-array metadata field by name",
      input: SetMetadataListFieldInput,
      errors: {
        InvalidMetadataListFieldError: {
          code: "INVALID_METADATA_LIST_FIELD",
          description: "Field name is not a recognized list metadata field",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidMetadataListFieldError } },
      ) {
        const LIST_METADATA_FIELDS = [
          "models",
          "hooksUsed",
          "dispatchTargets",
          "modules",
          "inputs",
          "outputs",
          "consumedBy",
          "alternatives",
          "consequences",
        ] as const;
        const { field, values } = action.input;
        const listField = LIST_METADATA_FIELDS.find((f) => f === field);
        if (!listField) {
          throw new InvalidMetadataListFieldError(
            `"${field}" is not a recognized list metadata field`,
          );
        }
        state[listField] = values;
        state.updatedAt = action.input.updatedAt;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.updatedAt;
        }
      },
    }),
  }),
});
