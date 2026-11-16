import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { DerivationPHState } from "document-models/derivation/v1";
import type {
  AddReseedEntryAction,
  AddSignalAction,
  InitializeDerivationAction,
  UpdateDimensionRationaleAction,
} from "./derivation-management/actions.js";

import { derivationDerivationManagementOperations } from "../src/reducers/derivation-management.js";

import {
  AddReseedEntryInputSchema,
  AddSignalInputSchema,
  InitializeDerivationInputSchema,
  UpdateDimensionRationaleInputSchema,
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

const stateReducer: StateReducer<DerivationPHState> = (
  state,
  action,
  dispatch,
) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "INITIALIZE_DERIVATION": {
      memoizedSchema(InitializeDerivationInputSchema).parse(action.input);

      derivationDerivationManagementOperations.initializeDerivationOperation(
        state.global,
        action as InitializeDerivationAction,
        dispatch,
      );

      break;
    }

    case "ADD_SIGNAL": {
      memoizedSchema(AddSignalInputSchema).parse(action.input);

      derivationDerivationManagementOperations.addSignalOperation(
        state.global,
        action as AddSignalAction,
        dispatch,
      );

      break;
    }

    case "ADD_RESEED_ENTRY": {
      memoizedSchema(AddReseedEntryInputSchema).parse(action.input);

      derivationDerivationManagementOperations.addReseedEntryOperation(
        state.global,
        action as AddReseedEntryAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_DIMENSION_RATIONALE": {
      memoizedSchema(UpdateDimensionRationaleInputSchema).parse(action.input);

      derivationDerivationManagementOperations.updateDimensionRationaleOperation(
        state.global,
        action as UpdateDimensionRationaleAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<DerivationPHState> = createReducer(stateReducer);
