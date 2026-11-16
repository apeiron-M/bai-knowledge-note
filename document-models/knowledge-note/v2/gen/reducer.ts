import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { KnowledgeNotePHState } from "document-models/knowledge-note/v2";
import type {
  PatchContentAction,
  SetContentAction,
  SetDescriptionAction,
  SetMetadataFieldAction,
  SetMetadataListFieldAction,
  SetNoteTypeAction,
  SetTitleAction,
} from "./content/actions.js";
import type {
  ApproveNoteAction,
  ArchiveNoteAction,
  RejectNoteAction,
  RestoreNoteAction,
  SubmitForReviewAction,
} from "./lifecycle/actions.js";
import type {
  AddLinkAction,
  AddTopicAction,
  RemoveLinkAction,
  RemoveTopicAction,
  UpdateLinkTypeAction,
} from "./linking/actions.js";
import type { SetLastViewedAction } from "./local/actions.js";
import type { SetProvenanceAction } from "./provenance/actions.js";

import { knowledgeNoteContentOperations } from "../src/reducers/content.js";
import { knowledgeNoteLifecycleOperations } from "../src/reducers/lifecycle.js";
import { knowledgeNoteLinkingOperations } from "../src/reducers/linking.js";
import { knowledgeNoteLocalOperations } from "../src/reducers/local.js";
import { knowledgeNoteProvenanceOperations } from "../src/reducers/provenance.js";

import {
  AddLinkInputSchema,
  AddTopicInputSchema,
  ApproveNoteInputSchema,
  ArchiveNoteInputSchema,
  PatchContentInputSchema,
  RejectNoteInputSchema,
  RemoveLinkInputSchema,
  RemoveTopicInputSchema,
  RestoreNoteInputSchema,
  SetContentInputSchema,
  SetDescriptionInputSchema,
  SetLastViewedInputSchema,
  SetMetadataFieldInputSchema,
  SetMetadataListFieldInputSchema,
  SetNoteTypeInputSchema,
  SetProvenanceInputSchema,
  SetTitleInputSchema,
  SubmitForReviewInputSchema,
  UpdateLinkTypeInputSchema,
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

const stateReducer: StateReducer<KnowledgeNotePHState> = (
  state,
  action,
  dispatch,
) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "SET_TITLE": {
      memoizedSchema(SetTitleInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setTitleOperation(
        state.global,
        action as SetTitleAction,
        dispatch,
      );

      break;
    }

    case "SET_DESCRIPTION": {
      memoizedSchema(SetDescriptionInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setDescriptionOperation(
        state.global,
        action as SetDescriptionAction,
        dispatch,
      );

      break;
    }

    case "SET_NOTE_TYPE": {
      memoizedSchema(SetNoteTypeInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setNoteTypeOperation(
        state.global,
        action as SetNoteTypeAction,
        dispatch,
      );

      break;
    }

    case "SET_CONTENT": {
      memoizedSchema(SetContentInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setContentOperation(
        state.global,
        action as SetContentAction,
        dispatch,
      );

      break;
    }

    case "PATCH_CONTENT": {
      memoizedSchema(PatchContentInputSchema).parse(action.input);

      knowledgeNoteContentOperations.patchContentOperation(
        state.global,
        action as PatchContentAction,
        dispatch,
      );

      break;
    }

    case "SET_METADATA_FIELD": {
      memoizedSchema(SetMetadataFieldInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setMetadataFieldOperation(
        state.global,
        action as SetMetadataFieldAction,
        dispatch,
      );

      break;
    }

    case "SET_METADATA_LIST_FIELD": {
      memoizedSchema(SetMetadataListFieldInputSchema).parse(action.input);

      knowledgeNoteContentOperations.setMetadataListFieldOperation(
        state.global,
        action as SetMetadataListFieldAction,
        dispatch,
      );

      break;
    }

    case "SET_PROVENANCE": {
      memoizedSchema(SetProvenanceInputSchema).parse(action.input);

      knowledgeNoteProvenanceOperations.setProvenanceOperation(
        state.global,
        action as SetProvenanceAction,
        dispatch,
      );

      break;
    }

    case "ADD_LINK": {
      memoizedSchema(AddLinkInputSchema).parse(action.input);

      knowledgeNoteLinkingOperations.addLinkOperation(
        state.global,
        action as AddLinkAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_LINK": {
      memoizedSchema(RemoveLinkInputSchema).parse(action.input);

      knowledgeNoteLinkingOperations.removeLinkOperation(
        state.global,
        action as RemoveLinkAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_LINK_TYPE": {
      memoizedSchema(UpdateLinkTypeInputSchema).parse(action.input);

      knowledgeNoteLinkingOperations.updateLinkTypeOperation(
        state.global,
        action as UpdateLinkTypeAction,
        dispatch,
      );

      break;
    }

    case "ADD_TOPIC": {
      memoizedSchema(AddTopicInputSchema).parse(action.input);

      knowledgeNoteLinkingOperations.addTopicOperation(
        state.global,
        action as AddTopicAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_TOPIC": {
      memoizedSchema(RemoveTopicInputSchema).parse(action.input);

      knowledgeNoteLinkingOperations.removeTopicOperation(
        state.global,
        action as RemoveTopicAction,
        dispatch,
      );

      break;
    }

    case "SUBMIT_FOR_REVIEW": {
      memoizedSchema(SubmitForReviewInputSchema).parse(action.input);

      knowledgeNoteLifecycleOperations.submitForReviewOperation(
        state.global,
        action as SubmitForReviewAction,
        dispatch,
      );

      break;
    }

    case "APPROVE_NOTE": {
      memoizedSchema(ApproveNoteInputSchema).parse(action.input);

      knowledgeNoteLifecycleOperations.approveNoteOperation(
        state.global,
        action as ApproveNoteAction,
        dispatch,
      );

      break;
    }

    case "REJECT_NOTE": {
      memoizedSchema(RejectNoteInputSchema).parse(action.input);

      knowledgeNoteLifecycleOperations.rejectNoteOperation(
        state.global,
        action as RejectNoteAction,
        dispatch,
      );

      break;
    }

    case "ARCHIVE_NOTE": {
      memoizedSchema(ArchiveNoteInputSchema).parse(action.input);

      knowledgeNoteLifecycleOperations.archiveNoteOperation(
        state.global,
        action as ArchiveNoteAction,
        dispatch,
      );

      break;
    }

    case "RESTORE_NOTE": {
      memoizedSchema(RestoreNoteInputSchema).parse(action.input);

      knowledgeNoteLifecycleOperations.restoreNoteOperation(
        state.global,
        action as RestoreNoteAction,
        dispatch,
      );

      break;
    }

    case "SET_LAST_VIEWED": {
      memoizedSchema(SetLastViewedInputSchema).parse(action.input);

      knowledgeNoteLocalOperations.setLastViewedOperation(
        state.local,
        action as SetLastViewedAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<KnowledgeNotePHState> =
  createReducer(stateReducer);
