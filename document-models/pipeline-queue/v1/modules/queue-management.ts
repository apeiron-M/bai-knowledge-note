/**
 * The PipelineQueue queue-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddTaskInput,
  AdvancePhaseInput,
  AssignTaskInput,
  BlockTaskInput,
  CompleteTaskInput,
  FailTaskInput,
  pipelineQueueModel,
  UnblockTaskInput,
} from "../definition.js";

export const pipelineQueueQueueManagement = pipelineQueueModel.module(
  "queue-management",
  {
    description: "Pipeline task lifecycle and phase progression",
    operations: (scopes) => ({
      addTask: scopes.global({
        description: "Add a new task to the pipeline",
        input: AddTaskInput,
        errors: {
          DuplicateTaskIdError: {
            code: "DUPLICATE_TASK_ID",
            description: "A task with this id already exists",
          },
        },
        reduce(state, _input, { action, errors: { DuplicateTaskIdError } }) {
          if (state.tasks.some((t) => t.id === action.input.id)) {
            throw new DuplicateTaskIdError(
              `Task ${action.input.id} already exists`,
            );
          }
          const phaseEntry = state.phaseOrder.find(
            (p) => p.taskType === action.input.taskType,
          );
          const firstPhase =
            action.input.currentPhase ||
            (phaseEntry ? phaseEntry.phases[0] : null);
          state.tasks.push({
            id: action.input.id,
            taskType: action.input.taskType,
            status: "PENDING",
            target: action.input.target,
            batchId: action.input.batchId || null,
            documentRef: action.input.documentRef || null,
            currentPhase: firstPhase || null,
            completedPhases: [],
            handoffs: [],
            assignedTo: null,
            createdAt: action.input.createdAt,
            updatedAt: null,
          });
          state.activeCount = (state.activeCount || 0) + 1;
        },
      }),
      assignTask: scopes.global({
        description: "Assign task to a processor or user",
        input: AssignTaskInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
          TaskAlreadyAssignedError: {
            code: "TASK_ALREADY_ASSIGNED",
            description: "The task is already assigned to another actor",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { TaskAlreadyAssignedError, TaskNotFoundError } },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (task.assignedTo) {
            throw new TaskAlreadyAssignedError(
              `Task ${task.id} is already assigned to ${task.assignedTo}`,
            );
          }
          task.assignedTo = action.input.assignedTo;
          task.status = "IN_PROGRESS";
          task.updatedAt = action.input.updatedAt;
          state.lastProcessedAt = action.input.updatedAt;
        },
      }),
      advancePhase: scopes.global({
        description: "Complete current phase, advance to next",
        input: AdvancePhaseInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
        },
        reduce(state, _input, { action, errors: { TaskNotFoundError } }) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          const handoff = action.input.handoff;
          task.handoffs.push({
            id: handoff.id,
            phase: handoff.phase,
            workDone: handoff.workDone,
            filesModified: handoff.filesModified,
            learnings: [],
            completedAt: handoff.completedAt,
            completedBy: handoff.completedBy || null,
          });
          if (task.currentPhase) {
            task.completedPhases.push(task.currentPhase);
          }
          const phaseEntry = state.phaseOrder.find(
            (p) => p.taskType === task.taskType,
          );
          if (phaseEntry) {
            const currentIdx = phaseEntry.phases.indexOf(
              task.currentPhase || "",
            );
            const nextPhase = phaseEntry.phases[currentIdx + 1];
            if (nextPhase) {
              task.currentPhase = nextPhase;
              task.status = "PENDING";
            } else {
              task.currentPhase = null;
              task.status = "DONE";
              state.completedCount = (state.completedCount || 0) + 1;
              state.activeCount = Math.max(0, (state.activeCount || 0) - 1);
            }
          }
          task.assignedTo = null;
          task.updatedAt = action.input.updatedAt;
          state.lastProcessedAt = action.input.updatedAt;
        },
      }),
      completeTask: scopes.global({
        description: "Mark task as done",
        input: CompleteTaskInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
        },
        reduce(state, _input, { action, errors: { TaskNotFoundError } }) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          task.status = "DONE";
          task.currentPhase = null;
          task.updatedAt = action.input.updatedAt;
          state.completedCount = (state.completedCount || 0) + 1;
          state.activeCount = Math.max(0, (state.activeCount || 0) - 1);
          state.lastProcessedAt = action.input.updatedAt;
        },
      }),
      failTask: scopes.global({
        description: "Mark task as failed",
        input: FailTaskInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
        },
        reduce(state, _input, { action, errors: { TaskNotFoundError } }) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          task.status = "FAILED";
          task.updatedAt = action.input.updatedAt;
          state.activeCount = Math.max(0, (state.activeCount || 0) - 1);
          state.lastProcessedAt = action.input.updatedAt;
        },
      }),
      blockTask: scopes.global({
        description: "Mark task as blocked",
        input: BlockTaskInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
        },
        reduce(state, _input, { action, errors: { TaskNotFoundError } }) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          task.status = "BLOCKED";
          task.updatedAt = action.input.updatedAt;
        },
      }),
      unblockTask: scopes.global({
        description: "Unblock a task",
        input: UnblockTaskInput,
        errors: {
          TaskNotFoundError: {
            code: "TASK_NOT_FOUND",
            description: "Task not found",
          },
          InvalidTaskStatusError: {
            code: "INVALID_TASK_STATUS",
            description: "Task is not in the expected status",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidTaskStatusError, TaskNotFoundError } },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (task.status !== "BLOCKED")
            throw new InvalidTaskStatusError("Task is not blocked");
          task.status = "PENDING";
          task.updatedAt = action.input.updatedAt;
        },
      }),
    }),
  },
);
