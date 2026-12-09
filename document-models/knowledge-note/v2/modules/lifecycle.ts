/**
 * The KnowledgeNote lifecycle operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  ApproveNoteInput,
  ArchiveNoteInput,
  knowledgeNoteModel,
  RejectNoteInput,
  RestoreNoteInput,
  SubmitForReviewInput,
} from "../definition.js";

export const knowledgeNoteLifecycle = knowledgeNoteModel.module("lifecycle", {
  description: "Status transitions with audit trail",
  operations: (scopes) => ({
    submitForReview: scopes.global({
      description: "Transition DRAFT → IN_REVIEW",
      input: SubmitForReviewInput,
      errors: {
        InvalidStatusTransitionError: {
          code: "INVALID_STATUS_TRANSITION",
          description: "Current status doesn't allow this transition",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidStatusTransitionError } },
      ) {
        if (state.status !== "DRAFT") {
          throw new InvalidStatusTransitionError(
            "Can only submit for review from DRAFT status",
          );
        }
        state.status = "IN_REVIEW";
        state.lifecycleEvents.push({
          id: action.input.id,
          fromStatus: "DRAFT",
          toStatus: "IN_REVIEW",
          actor: action.input.actor,
          timestamp: action.input.timestamp,
          comment: action.input.comment || null,
        });
        state.updatedAt = action.input.timestamp;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.timestamp;
        }
      },
    }),
    approveNote: scopes.global({
      description: "Transition IN_REVIEW → CANONICAL (actor ≠ author)",
      input: ApproveNoteInput,
      errors: {
        InvalidStatusTransitionError: {
          code: "INVALID_STATUS_TRANSITION",
          description: "Current status doesn't allow this transition",
        },
        SelfApprovalError: {
          code: "SELF_APPROVAL",
          description: "Actor cannot approve their own note",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidStatusTransitionError, SelfApprovalError } },
      ) {
        if (state.status !== "IN_REVIEW") {
          throw new InvalidStatusTransitionError(
            "Can only approve from IN_REVIEW status",
          );
        }
        if (
          state.provenance &&
          state.provenance.author === action.input.actor
        ) {
          throw new SelfApprovalError("Actor cannot approve their own note");
        }
        state.status = "CANONICAL";
        state.lifecycleEvents.push({
          id: action.input.id,
          fromStatus: "IN_REVIEW",
          toStatus: "CANONICAL",
          actor: action.input.actor,
          timestamp: action.input.timestamp,
          comment: action.input.comment || null,
        });
        state.updatedAt = action.input.timestamp;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.timestamp;
        }
      },
    }),
    rejectNote: scopes.global({
      description: "Transition IN_REVIEW → DRAFT with feedback",
      input: RejectNoteInput,
      errors: {
        InvalidStatusTransitionError: {
          code: "INVALID_STATUS_TRANSITION",
          description: "Current status doesn't allow this transition",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidStatusTransitionError } },
      ) {
        if (state.status !== "IN_REVIEW") {
          throw new InvalidStatusTransitionError(
            "Can only reject from IN_REVIEW status",
          );
        }
        state.status = "DRAFT";
        state.lifecycleEvents.push({
          id: action.input.id,
          fromStatus: "IN_REVIEW",
          toStatus: "DRAFT",
          actor: action.input.actor,
          timestamp: action.input.timestamp,
          comment: action.input.comment,
        });
        state.updatedAt = action.input.timestamp;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.timestamp;
        }
      },
    }),
    archiveNote: scopes.global({
      description: "Transition CANONICAL → ARCHIVED",
      input: ArchiveNoteInput,
      errors: {
        InvalidStatusTransitionError: {
          code: "INVALID_STATUS_TRANSITION",
          description: "Current status doesn't allow this transition",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidStatusTransitionError } },
      ) {
        if (state.status !== "CANONICAL") {
          throw new InvalidStatusTransitionError(
            "Can only archive from CANONICAL status",
          );
        }
        state.status = "ARCHIVED";
        state.lifecycleEvents.push({
          id: action.input.id,
          fromStatus: "CANONICAL",
          toStatus: "ARCHIVED",
          actor: action.input.actor,
          timestamp: action.input.timestamp,
          comment: action.input.comment,
        });
        state.updatedAt = action.input.timestamp;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.timestamp;
        }
      },
    }),
    restoreNote: scopes.global({
      description: "Transition ARCHIVED → DRAFT",
      input: RestoreNoteInput,
      errors: {
        InvalidStatusTransitionError: {
          code: "INVALID_STATUS_TRANSITION",
          description: "Current status doesn't allow this transition",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { InvalidStatusTransitionError } },
      ) {
        if (state.status !== "ARCHIVED") {
          throw new InvalidStatusTransitionError(
            "Can only restore from ARCHIVED status",
          );
        }
        state.status = "DRAFT";
        state.lifecycleEvents.push({
          id: action.input.id,
          fromStatus: "ARCHIVED",
          toStatus: "DRAFT",
          actor: action.input.actor,
          timestamp: action.input.timestamp,
          comment: action.input.comment || null,
        });
        state.updatedAt = action.input.timestamp;
        if (state.provenance) {
          state.provenance.updatedAt = action.input.timestamp;
        }
      },
    }),
  }),
});
