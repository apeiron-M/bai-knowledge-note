import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { SourcePHState } from "document-models/source/v1";
import type {
  AddExtractedClaimAction,
  IngestSourceAction,
  RecordExtractionStatsAction,
  RemoveExtractedClaimAction,
  SetSourceStatusAction,
} from "./source-management/actions.js";

import { sourceSourceManagementOperations } from "../src/reducers/source-management.js";

import {
  AddExtractedClaimInputSchema,
  IngestSourceInputSchema,
  RecordExtractionStatsInputSchema,
  RemoveExtractedClaimInputSchema,
  SetSourceStatusInputSchema,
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

const stateReducer: StateReducer<SourcePHState> = (state, action, dispatch) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "INGEST_SOURCE": {
      memoizedSchema(IngestSourceInputSchema).parse(action.input);

      sourceSourceManagementOperations.ingestSourceOperation(
        state.global,
        action as IngestSourceAction,
        dispatch,
      );

      break;
    }

    case "SET_SOURCE_STATUS": {
      memoizedSchema(SetSourceStatusInputSchema).parse(action.input);

      sourceSourceManagementOperations.setSourceStatusOperation(
        state.global,
        action as SetSourceStatusAction,
        dispatch,
      );

      break;
    }

    case "ADD_EXTRACTED_CLAIM": {
      memoizedSchema(AddExtractedClaimInputSchema).parse(action.input);

      sourceSourceManagementOperations.addExtractedClaimOperation(
        state.global,
        action as AddExtractedClaimAction,
        dispatch,
      );

      break;
    }

    case "RECORD_EXTRACTION_STATS": {
      memoizedSchema(RecordExtractionStatsInputSchema).parse(action.input);

      sourceSourceManagementOperations.recordExtractionStatsOperation(
        state.global,
        action as RecordExtractionStatsAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_EXTRACTED_CLAIM": {
      memoizedSchema(RemoveExtractedClaimInputSchema).parse(action.input);

      sourceSourceManagementOperations.removeExtractedClaimOperation(
        state.global,
        action as RemoveExtractedClaimAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<SourcePHState> = createReducer(stateReducer);
