import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { TensionPHState } from "document-models/tension/v1";
import type {
  AddInvolvedRefAction,
  CreateTensionAction,
  DissolveTensionAction,
  ResolveTensionAction,
} from "./tension-management/actions.js";

import { tensionTensionManagementOperations } from "../src/reducers/tension-management.js";

import {
  AddInvolvedRefInputSchema,
  CreateTensionInputSchema,
  DissolveTensionInputSchema,
  ResolveTensionInputSchema,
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

const stateReducer: StateReducer<TensionPHState> = (
  state,
  action,
  dispatch,
) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "CREATE_TENSION": {
      memoizedSchema(CreateTensionInputSchema).parse(action.input);

      tensionTensionManagementOperations.createTensionOperation(
        state.global,
        action as CreateTensionAction,
        dispatch,
      );

      break;
    }

    case "RESOLVE_TENSION": {
      memoizedSchema(ResolveTensionInputSchema).parse(action.input);

      tensionTensionManagementOperations.resolveTensionOperation(
        state.global,
        action as ResolveTensionAction,
        dispatch,
      );

      break;
    }

    case "DISSOLVE_TENSION": {
      memoizedSchema(DissolveTensionInputSchema).parse(action.input);

      tensionTensionManagementOperations.dissolveTensionOperation(
        state.global,
        action as DissolveTensionAction,
        dispatch,
      );

      break;
    }

    case "ADD_INVOLVED_REF": {
      memoizedSchema(AddInvolvedRefInputSchema).parse(action.input);

      tensionTensionManagementOperations.addInvolvedRefOperation(
        state.global,
        action as AddInvolvedRefAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<TensionPHState> = createReducer(stateReducer);
