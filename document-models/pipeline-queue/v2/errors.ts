/**
 * The operation errors of version 2 of bai/pipeline-queue.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const DuplicateTaskIdError = ph.error("DuplicateTaskIdError", {
  code: "DUPLICATE_TASK_ID",
  description: "A task with this id already exists",
});

export const UnknownTaskTypeError = ph.error("UnknownTaskTypeError", {
  code: "UNKNOWN_TASK_TYPE",
  description:
    "taskType has no entry in phaseOrder; such a task could never advance or complete",
});

export const InvalidPhaseError = ph.error("InvalidPhaseError", {
  code: "INVALID_PHASE",
  description: "currentPhase is not a phase of the task type",
});

export const TaskNotFoundError = ph.error("TaskNotFoundError", {
  code: "TASK_NOT_FOUND",
  description: "Task not found",
});

export const TaskAlreadyAssignedError = ph.error("TaskAlreadyAssignedError", {
  code: "TASK_ALREADY_ASSIGNED",
  description: "The task is already assigned to another actor",
});

export const TaskNotPendingError = ph.error("TaskNotPendingError", {
  code: "TASK_NOT_PENDING",
  description:
    "Only a PENDING task can be assigned. An IN_PROGRESS task is already being worked; a DONE or FAILED task is finished (retry it by adding a new task).",
});

export const InvalidTaskStatusError = ph.error("InvalidTaskStatusError", {
  code: "INVALID_TASK_STATUS",
});

export const PhaseMismatchError = ph.error("PhaseMismatchError", {
  code: "PHASE_MISMATCH",
  description: "The handoff names a phase other than the task's current phase",
});
