import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { PipelineQueuePHState } from "document-models/pipeline-queue/v2";
import type {
  AddTaskAction,
  AdvancePhaseAction,
  AssignTaskAction,
  BlockTaskAction,
  CompleteTaskAction,
  FailTaskAction,
  ReconcileCountersAction,
  UnblockTaskAction,
} from "./queue-management/actions.js";

import { pipelineQueueQueueManagementOperations } from "../src/reducers/queue-management.js";

import {
  AddTaskInputSchema,
  AdvancePhaseInputSchema,
  AssignTaskInputSchema,
  BlockTaskInputSchema,
  CompleteTaskInputSchema,
  FailTaskInputSchema,
  ReconcileCountersInputSchema,
  UnblockTaskInputSchema,
} from "./schema/zod.js";

const schemaMemo = new Map<() => unknown, unknown>();

function memoizedSchema<T>(makeSchema: () => T): T {
  let schema = schemaMemo.get(makeSchema) as T | undefined;
  if (schema === undefined) {
    schema = makeSchema();
    schemaMemo.set(makeSchema, schema);
  }
  return schema;
}

const stateReducer: StateReducer<PipelineQueuePHState> = (
  state,
  action,
  dispatch,
) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "ADD_TASK": {
      memoizedSchema(AddTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.addTaskOperation(
        state.global,
        action as AddTaskAction,
        dispatch,
      );

      break;
    }

    case "ASSIGN_TASK": {
      memoizedSchema(AssignTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.assignTaskOperation(
        state.global,
        action as AssignTaskAction,
        dispatch,
      );

      break;
    }

    case "ADVANCE_PHASE": {
      memoizedSchema(AdvancePhaseInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.advancePhaseOperation(
        state.global,
        action as AdvancePhaseAction,
        dispatch,
      );

      break;
    }

    case "COMPLETE_TASK": {
      memoizedSchema(CompleteTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.completeTaskOperation(
        state.global,
        action as CompleteTaskAction,
        dispatch,
      );

      break;
    }

    case "FAIL_TASK": {
      memoizedSchema(FailTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.failTaskOperation(
        state.global,
        action as FailTaskAction,
        dispatch,
      );

      break;
    }

    case "BLOCK_TASK": {
      memoizedSchema(BlockTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.blockTaskOperation(
        state.global,
        action as BlockTaskAction,
        dispatch,
      );

      break;
    }

    case "UNBLOCK_TASK": {
      memoizedSchema(UnblockTaskInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.unblockTaskOperation(
        state.global,
        action as UnblockTaskAction,
        dispatch,
      );

      break;
    }

    case "RECONCILE_COUNTERS": {
      memoizedSchema(ReconcileCountersInputSchema).parse(action.input);

      pipelineQueueQueueManagementOperations.reconcileCountersOperation(
        state.global,
        action as ReconcileCountersAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<PipelineQueuePHState> =
  createReducer(stateReducer);
