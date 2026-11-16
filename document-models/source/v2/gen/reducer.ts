import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { SourcePHState } from "document-models/source/v2";
import type {
  AddAttachmentAction,
  AddExtractedClaimAction,
  AttachOriginalFileAction,
  IngestSourceAction,
  RecordExtractionStatsAction,
  RemoveAttachmentAction,
  RemoveExtractedClaimAction,
  SetSourceStatusAction,
} from "./source-management/actions.js";

import { sourceSourceManagementOperations } from "../src/reducers/source-management.js";

import {
  AddAttachmentInputSchema,
  AddExtractedClaimInputSchema,
  AttachOriginalFileInputSchema,
  IngestSourceInputSchema,
  RecordExtractionStatsInputSchema,
  RemoveAttachmentInputSchema,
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

    case "ATTACH_ORIGINAL_FILE": {
      memoizedSchema(AttachOriginalFileInputSchema).parse(action.input);

      sourceSourceManagementOperations.attachOriginalFileOperation(
        state.global,
        action as AttachOriginalFileAction,
        dispatch,
      );

      break;
    }

    case "ADD_ATTACHMENT": {
      memoizedSchema(AddAttachmentInputSchema).parse(action.input);

      sourceSourceManagementOperations.addAttachmentOperation(
        state.global,
        action as AddAttachmentAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_ATTACHMENT": {
      memoizedSchema(RemoveAttachmentInputSchema).parse(action.input);

      sourceSourceManagementOperations.removeAttachmentOperation(
        state.global,
        action as RemoveAttachmentAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<SourcePHState> = createReducer(stateReducer);
