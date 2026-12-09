/**
 * The PipelineQueue queue-management operations of version 2: their errors and reducers.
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
  ReconcileCountersInput,
  UnblockTaskInput,
} from "../definition.js";

// Status guards. `completedCount` / `activeCount` are incremented and
// decremented by these reducers, so an operation applied to a task that is
// already terminal corrupts the counters for good (a live queue reached
// completedCount 139 for 81 tasks this way). Terminal = DONE | FAILED; a
// FAILED task is retried by adding a new task, never by advancing it.
const isTerminal = (status: string) => status === "DONE" || status === "FAILED";

const isWorkable = (status: string) =>
  status === "PENDING" || status === "IN_PROGRESS";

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
          UnknownTaskTypeError: {
            code: "UNKNOWN_TASK_TYPE",
            description:
              "taskType has no entry in phaseOrder; such a task could never advance or complete",
          },
          InvalidPhaseError: {
            code: "INVALID_PHASE",
            description: "currentPhase is not a phase of the task type",
          },
        },
        reduce(
          state,
          _input,
          {
            action,
            errors: {
              DuplicateTaskIdError,
              InvalidPhaseError,
              UnknownTaskTypeError,
            },
          },
        ) {
          if (state.tasks.some((t) => t.id === action.input.id)) {
            throw new DuplicateTaskIdError(
              `Task ${action.input.id} already exists`,
            );
          }
          const phaseEntry = state.phaseOrder.find(
            (p) => p.taskType === action.input.taskType,
          );
          if (!phaseEntry) {
            throw new UnknownTaskTypeError(
              `No phase order is defined for task type ${action.input.taskType}`,
            );
          }
          const firstPhase = action.input.currentPhase || phaseEntry.phases[0];
          if (!phaseEntry.phases.includes(firstPhase)) {
            throw new InvalidPhaseError(
              `${firstPhase} is not a phase of task type ${action.input.taskType}`,
            );
          }
          state.tasks.push({
            id: action.input.id,
            taskType: action.input.taskType,
            status: "PENDING",
            target: action.input.target,
            batchId: action.input.batchId || null,
            documentRef: action.input.documentRef || null,
            currentPhase: firstPhase,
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
          TaskNotPendingError: {
            code: "TASK_NOT_PENDING",
            description:
              "Only a PENDING task can be assigned. An IN_PROGRESS task is already being worked; a DONE or FAILED task is finished (retry it by adding a new task).",
          },
        },
        reduce(
          state,
          _input,
          {
            action,
            errors: {
              TaskAlreadyAssignedError,
              TaskNotFoundError,
              TaskNotPendingError,
            },
          },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (task.assignedTo) {
            throw new TaskAlreadyAssignedError(
              `Task ${task.id} is already assigned to ${task.assignedTo}`,
            );
          }
          // Only a queued task can be taken. Assigning a DONE or FAILED task would
          // revive it as IN_PROGRESS and every later operation on it would skew
          // completedCount and activeCount for good.
          if (task.status !== "PENDING") {
            throw new TaskNotPendingError(
              `Task ${task.id} is ${task.status}; only a PENDING task can be assigned`,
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
          InvalidTaskStatusError: {
            code: "INVALID_TASK_STATUS",
            description:
              "Only PENDING or IN_PROGRESS tasks advance; a DONE task must not be resurrected",
          },
          PhaseMismatchError: {
            code: "PHASE_MISMATCH",
            description:
              "The handoff names a phase other than the task's current phase",
          },
        },
        reduce(
          state,
          _input,
          {
            action,
            errors: {
              InvalidTaskStatusError,
              PhaseMismatchError,
              TaskNotFoundError,
            },
          },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (!isWorkable(task.status)) {
            throw new InvalidTaskStatusError(
              `Task ${task.id} is ${task.status}; only PENDING or IN_PROGRESS tasks advance`,
            );
          }
          const handoff = action.input.handoff;
          // A task with no current phase (legacy: created before ADD_TASK checked
          // taskType) cannot advance; COMPLETE_TASK or FAIL_TASK is its exit.
          const current = task.currentPhase;
          if (current === null || handoff.phase !== current) {
            throw new PhaseMismatchError(
              `Handoff is for phase ${handoff.phase} but the task is at ${current}`,
            );
          }
          task.handoffs.push({
            id: handoff.id,
            phase: handoff.phase,
            workDone: handoff.workDone,
            filesModified: handoff.filesModified,
            learnings: [],
            completedAt: handoff.completedAt,
            completedBy: handoff.completedBy || null,
          });
          task.completedPhases.push(current);
          const phaseEntry = state.phaseOrder.find(
            (p) => p.taskType === task.taskType,
          );
          // No phase order (legacy task type): there is no next phase, so it settles.
          const nextPhase = phaseEntry
            ? phaseEntry.phases[phaseEntry.phases.indexOf(current) + 1]
            : undefined;
          if (nextPhase) {
            task.currentPhase = nextPhase;
            task.status = "PENDING";
          } else {
            task.currentPhase = null;
            task.status = "DONE";
            state.completedCount = (state.completedCount || 0) + 1;
            state.activeCount = Math.max(0, (state.activeCount || 0) - 1);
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
          InvalidTaskStatusError: {
            code: "INVALID_TASK_STATUS",
            description:
              "Task is already DONE or FAILED; completing again double-counts completedCount",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidTaskStatusError, TaskNotFoundError } },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (isTerminal(task.status)) {
            throw new InvalidTaskStatusError(
              `Task ${task.id} is already ${task.status}`,
            );
          }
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
          InvalidTaskStatusError: {
            code: "INVALID_TASK_STATUS",
            description:
              "Task is already DONE or FAILED; failing again decrements activeCount twice",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidTaskStatusError, TaskNotFoundError } },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (isTerminal(task.status)) {
            throw new InvalidTaskStatusError(
              `Task ${task.id} is already ${task.status}`,
            );
          }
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
          InvalidTaskStatusError: {
            code: "INVALID_TASK_STATUS",
            description: "Only PENDING or IN_PROGRESS tasks can be blocked",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { InvalidTaskStatusError, TaskNotFoundError } },
        ) {
          const task = state.tasks.find((t) => t.id === action.input.taskId);
          if (!task) throw new TaskNotFoundError("Task not found");
          if (!isWorkable(task.status)) {
            throw new InvalidTaskStatusError(
              `Task ${task.id} is ${task.status}; only PENDING or IN_PROGRESS tasks can be blocked`,
            );
          }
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
      reconcileCounters: scopes.global({
        description: "Recompute completedCount and activeCount from the tasks",
        input: ReconcileCountersInput,
        reduce(state, _input, { action }) {
          // Derived counters can drift when history predates the status guards (a live
          // queue reached completedCount 139 for 81 tasks). Recompute both from the
          // tasks — the one source of truth — as an auditable operation.
          state.completedCount = state.tasks.filter(
            (t) => t.status === "DONE",
          ).length;
          state.activeCount = state.tasks.filter(
            (t) =>
              t.status === "PENDING" ||
              t.status === "IN_PROGRESS" ||
              t.status === "BLOCKED",
          ).length;
          state.lastProcessedAt = action.input.updatedAt;
        },
      }),
    }),
  },
);
