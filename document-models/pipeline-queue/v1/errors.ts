/**
 * The operation errors of version 1 of bai/pipeline-queue.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const DuplicateTaskIdError = ph.error("DuplicateTaskIdError", {
  code: "DUPLICATE_TASK_ID",
  description: "A task with this id already exists",
});

export const TaskNotFoundError = ph.error("TaskNotFoundError", {
  code: "TASK_NOT_FOUND",
  description: "Task not found",
});

export const TaskAlreadyAssignedError = ph.error("TaskAlreadyAssignedError", {
  code: "TASK_ALREADY_ASSIGNED",
  description: "The task is already assigned to another actor",
});

export const InvalidTaskStatusError = ph.error("InvalidTaskStatusError", {
  code: "INVALID_TASK_STATUS",
  description: "Task is not in the expected status",
});
