import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { MocPHState } from "document-models/moc/v1";
import type {
  AddChildMocAction,
  AddCoreIdeaAction,
  AddOpenQuestionAction,
  AddTensionAction,
  CreateMocAction,
  RemoveChildMocAction,
  RemoveCoreIdeaAction,
  RemoveOpenQuestionAction,
  RemoveTensionAction,
  ReorderCoreIdeasAction,
  SetMetadataFieldAction,
  UpdateCoreIdeaAction,
  UpdateDescriptionAction,
  UpdateOrientationAction,
} from "./moc-management/actions.js";

import { mocMocManagementOperations } from "../src/reducers/moc-management.js";

import {
  AddChildMocInputSchema,
  AddCoreIdeaInputSchema,
  AddOpenQuestionInputSchema,
  AddTensionInputSchema,
  CreateMocInputSchema,
  RemoveChildMocInputSchema,
  RemoveCoreIdeaInputSchema,
  RemoveOpenQuestionInputSchema,
  RemoveTensionInputSchema,
  ReorderCoreIdeasInputSchema,
  SetMetadataFieldInputSchema,
  UpdateCoreIdeaInputSchema,
  UpdateDescriptionInputSchema,
  UpdateOrientationInputSchema,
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

const stateReducer: StateReducer<MocPHState> = (state, action, dispatch) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "CREATE_MOC": {
      memoizedSchema(CreateMocInputSchema).parse(action.input);

      mocMocManagementOperations.createMocOperation(
        state.global,
        action as CreateMocAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_ORIENTATION": {
      memoizedSchema(UpdateOrientationInputSchema).parse(action.input);

      mocMocManagementOperations.updateOrientationOperation(
        state.global,
        action as UpdateOrientationAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_DESCRIPTION": {
      memoizedSchema(UpdateDescriptionInputSchema).parse(action.input);

      mocMocManagementOperations.updateDescriptionOperation(
        state.global,
        action as UpdateDescriptionAction,
        dispatch,
      );

      break;
    }

    case "ADD_CORE_IDEA": {
      memoizedSchema(AddCoreIdeaInputSchema).parse(action.input);

      mocMocManagementOperations.addCoreIdeaOperation(
        state.global,
        action as AddCoreIdeaAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_CORE_IDEA": {
      memoizedSchema(UpdateCoreIdeaInputSchema).parse(action.input);

      mocMocManagementOperations.updateCoreIdeaOperation(
        state.global,
        action as UpdateCoreIdeaAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_CORE_IDEA": {
      memoizedSchema(RemoveCoreIdeaInputSchema).parse(action.input);

      mocMocManagementOperations.removeCoreIdeaOperation(
        state.global,
        action as RemoveCoreIdeaAction,
        dispatch,
      );

      break;
    }

    case "REORDER_CORE_IDEAS": {
      memoizedSchema(ReorderCoreIdeasInputSchema).parse(action.input);

      mocMocManagementOperations.reorderCoreIdeasOperation(
        state.global,
        action as ReorderCoreIdeasAction,
        dispatch,
      );

      break;
    }

    case "ADD_TENSION": {
      memoizedSchema(AddTensionInputSchema).parse(action.input);

      mocMocManagementOperations.addTensionOperation(
        state.global,
        action as AddTensionAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_TENSION": {
      memoizedSchema(RemoveTensionInputSchema).parse(action.input);

      mocMocManagementOperations.removeTensionOperation(
        state.global,
        action as RemoveTensionAction,
        dispatch,
      );

      break;
    }

    case "ADD_OPEN_QUESTION": {
      memoizedSchema(AddOpenQuestionInputSchema).parse(action.input);

      mocMocManagementOperations.addOpenQuestionOperation(
        state.global,
        action as AddOpenQuestionAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_OPEN_QUESTION": {
      memoizedSchema(RemoveOpenQuestionInputSchema).parse(action.input);

      mocMocManagementOperations.removeOpenQuestionOperation(
        state.global,
        action as RemoveOpenQuestionAction,
        dispatch,
      );

      break;
    }

    case "ADD_CHILD_MOC": {
      memoizedSchema(AddChildMocInputSchema).parse(action.input);

      mocMocManagementOperations.addChildMocOperation(
        state.global,
        action as AddChildMocAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_CHILD_MOC": {
      memoizedSchema(RemoveChildMocInputSchema).parse(action.input);

      mocMocManagementOperations.removeChildMocOperation(
        state.global,
        action as RemoveChildMocAction,
        dispatch,
      );

      break;
    }

    case "SET_METADATA_FIELD": {
      memoizedSchema(SetMetadataFieldInputSchema).parse(action.input);

      mocMocManagementOperations.setMetadataFieldOperation(
        state.global,
        action as SetMetadataFieldAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<MocPHState> = createReducer(stateReducer);
