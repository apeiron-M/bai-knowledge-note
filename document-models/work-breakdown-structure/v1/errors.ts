/**
 * The operation errors of version 1 of bai/wbs.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const GoalNotFoundError = ph.error("GoalNotFoundError", {
  code: "GOAL_NOT_FOUND",
  description: "No goal with this id",
});

export const DuplicateNoteIdError = ph.error("DuplicateNoteIdError", {
  code: "DUPLICATE_NOTE_ID",
  description: "A note with this id already exists on the goal",
});

export const NoteNotFoundError = ph.error("NoteNotFoundError", {
  code: "NOTE_NOT_FOUND",
  description: "No note with this id on the goal",
});

export const DuplicateGoalIdError = ph.error("DuplicateGoalIdError", {
  code: "DUPLICATE_GOAL_ID",
  description: "A goal with this id already exists",
});

export const InvalidParentError = ph.error("InvalidParentError", {
  code: "INVALID_PARENT",
  description: "parentId is the goal itself or one of its descendants",
});

export const MissingBlockReasonError = ph.error("MissingBlockReasonError", {
  code: "MISSING_BLOCK_REASON",
  description: "status BLOCKED requires a non-empty blockReason",
});

export const DependencyNotFoundError = ph.error("DependencyNotFoundError", {
  code: "DEPENDENCY_NOT_FOUND",
  description: "A dependency id does not exist in this WBS",
});

export const InvalidDependencyError = ph.error("InvalidDependencyError", {
  code: "INVALID_DEPENDENCY",
  description: "A goal cannot depend on itself",
});
