/**
 * Version 2 of the KnowledgeNote document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use KnowledgeNoteV2 and
 * DocumentOf<typeof KnowledgeNoteV2> from the model instead.
 */
import {
  PHDocumentController,
  createBaseState,
  defaultBaseState,
  type DocumentModelUtils,
  type GlobalStateOf,
  type PHAuthState,
  type PHBaseState,
  type PHDocument,
  type PHDocumentState,
  type SignalDispatch,
} from "document-model";
import { KnowledgeNoteV2, knowledgeNoteUpgradeManifest } from "../family.js";
import { type KnowledgeNoteLocalState } from "./schema.js";
import * as customUtils from "./utils.js";

export const KnowledgeNote = KnowledgeNoteV2;

export const reducer = KnowledgeNote.reducer;

export const actions = KnowledgeNote.actions;

export const utils = { ...KnowledgeNote.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  KnowledgeNote.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } =
  knowledgeNoteUpgradeManifest;

export type KnowledgeNoteGlobalState = GlobalStateOf<typeof KnowledgeNote>;

export type KnowledgeNotePHState = PHBaseState & {
  global: KnowledgeNoteGlobalState;
  local: KnowledgeNoteLocalState;
};

export type KnowledgeNoteDocument = PHDocument<KnowledgeNotePHState>;

export const {
  setTitle,
  setDescription,
  setNoteType,
  setContent,
  patchContent,
  setMetadataField,
  setMetadataListField,
  setProvenance,
  addLink,
  removeLink,
  updateLinkType,
  addTopic,
  removeTopic,
  submitForReview,
  approveNote,
  rejectNote,
  archiveNote,
  restoreNote,
  setLastViewed,
} = KnowledgeNote.actions;

export type SetTitleAction = ReturnType<typeof setTitle>;

export type SetDescriptionAction = ReturnType<typeof setDescription>;

export type SetNoteTypeAction = ReturnType<typeof setNoteType>;

export type SetContentAction = ReturnType<typeof setContent>;

export type PatchContentAction = ReturnType<typeof patchContent>;

export type SetMetadataFieldAction = ReturnType<typeof setMetadataField>;

export type SetMetadataListFieldAction = ReturnType<
  typeof setMetadataListField
>;

export type SetProvenanceAction = ReturnType<typeof setProvenance>;

export type AddLinkAction = ReturnType<typeof addLink>;

export type RemoveLinkAction = ReturnType<typeof removeLink>;

export type UpdateLinkTypeAction = ReturnType<typeof updateLinkType>;

export type AddTopicAction = ReturnType<typeof addTopic>;

export type RemoveTopicAction = ReturnType<typeof removeTopic>;

export type SubmitForReviewAction = ReturnType<typeof submitForReview>;

export type ApproveNoteAction = ReturnType<typeof approveNote>;

export type RejectNoteAction = ReturnType<typeof rejectNote>;

export type ArchiveNoteAction = ReturnType<typeof archiveNote>;

export type RestoreNoteAction = ReturnType<typeof restoreNote>;

export type SetLastViewedAction = ReturnType<typeof setLastViewed>;

export type KnowledgeNoteContentAction =
  | SetTitleAction
  | SetDescriptionAction
  | SetNoteTypeAction
  | SetContentAction
  | PatchContentAction
  | SetMetadataFieldAction
  | SetMetadataListFieldAction;

export interface KnowledgeNoteContentOperations {
  setTitleOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetTitleAction,
    dispatch?: SignalDispatch,
  ) => void;
  setDescriptionOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetDescriptionAction,
    dispatch?: SignalDispatch,
  ) => void;
  setNoteTypeOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetNoteTypeAction,
    dispatch?: SignalDispatch,
  ) => void;
  setContentOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetContentAction,
    dispatch?: SignalDispatch,
  ) => void;
  patchContentOperation: (
    state: KnowledgeNoteGlobalState,
    action: PatchContentAction,
    dispatch?: SignalDispatch,
  ) => void;
  setMetadataFieldOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetMetadataFieldAction,
    dispatch?: SignalDispatch,
  ) => void;
  setMetadataListFieldOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetMetadataListFieldAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const knowledgeNoteContentActions = {
  setTitle,
  setDescription,
  setNoteType,
  setContent,
  patchContent,
  setMetadataField,
  setMetadataListField,
};

export type KnowledgeNoteProvenanceAction = SetProvenanceAction;

export interface KnowledgeNoteProvenanceOperations {
  setProvenanceOperation: (
    state: KnowledgeNoteGlobalState,
    action: SetProvenanceAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const knowledgeNoteProvenanceActions = { setProvenance };

export type KnowledgeNoteLinkingAction =
  | AddLinkAction
  | RemoveLinkAction
  | UpdateLinkTypeAction
  | AddTopicAction
  | RemoveTopicAction;

export interface KnowledgeNoteLinkingOperations {
  addLinkOperation: (
    state: KnowledgeNoteGlobalState,
    action: AddLinkAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeLinkOperation: (
    state: KnowledgeNoteGlobalState,
    action: RemoveLinkAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateLinkTypeOperation: (
    state: KnowledgeNoteGlobalState,
    action: UpdateLinkTypeAction,
    dispatch?: SignalDispatch,
  ) => void;
  addTopicOperation: (
    state: KnowledgeNoteGlobalState,
    action: AddTopicAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeTopicOperation: (
    state: KnowledgeNoteGlobalState,
    action: RemoveTopicAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const knowledgeNoteLinkingActions = {
  addLink,
  removeLink,
  updateLinkType,
  addTopic,
  removeTopic,
};

export type KnowledgeNoteLifecycleAction =
  | SubmitForReviewAction
  | ApproveNoteAction
  | RejectNoteAction
  | ArchiveNoteAction
  | RestoreNoteAction;

export interface KnowledgeNoteLifecycleOperations {
  submitForReviewOperation: (
    state: KnowledgeNoteGlobalState,
    action: SubmitForReviewAction,
    dispatch?: SignalDispatch,
  ) => void;
  approveNoteOperation: (
    state: KnowledgeNoteGlobalState,
    action: ApproveNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
  rejectNoteOperation: (
    state: KnowledgeNoteGlobalState,
    action: RejectNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
  archiveNoteOperation: (
    state: KnowledgeNoteGlobalState,
    action: ArchiveNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
  restoreNoteOperation: (
    state: KnowledgeNoteGlobalState,
    action: RestoreNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const knowledgeNoteLifecycleActions = {
  submitForReview,
  approveNote,
  rejectNote,
  archiveNote,
  restoreNote,
};

export type KnowledgeNoteLocalAction = SetLastViewedAction;

export interface KnowledgeNoteLocalOperations {
  setLastViewedOperation: (
    state: KnowledgeNoteLocalState,
    action: SetLastViewedAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const knowledgeNoteLocalActions = { setLastViewed };

export type KnowledgeNoteAction =
  | KnowledgeNoteContentAction
  | KnowledgeNoteProvenanceAction
  | KnowledgeNoteLinkingAction
  | KnowledgeNoteLifecycleAction
  | KnowledgeNoteLocalAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<KnowledgeNotePHState> =
  KnowledgeNote.utils;

export function isKnowledgeNoteDocument(
  document: unknown,
): document is KnowledgeNoteDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsKnowledgeNoteDocument(
  document: unknown,
): asserts document is KnowledgeNoteDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isKnowledgeNoteState(
  state: unknown,
): state is KnowledgeNotePHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsKnowledgeNoteState(
  state: unknown,
): asserts state is KnowledgeNotePHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: KnowledgeNoteGlobalState =
  KnowledgeNote.utils.createState().global;

export const initialLocalState: KnowledgeNoteLocalState =
  KnowledgeNote.utils.createState().local;

export function defaultGlobalState(): KnowledgeNoteGlobalState {
  return KnowledgeNote.utils.createState().global;
}

export function defaultLocalState(): KnowledgeNoteLocalState {
  return KnowledgeNote.utils.createState().local;
}

export function defaultPHState(): KnowledgeNotePHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<KnowledgeNoteGlobalState>,
): KnowledgeNoteGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<KnowledgeNoteLocalState>,
): KnowledgeNoteLocalState {
  return {
    ...defaultLocalState(),
    ...(state || {}),
  };
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<KnowledgeNoteGlobalState>,
  localState?: Partial<KnowledgeNoteLocalState>,
): KnowledgeNotePHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createKnowledgeNoteDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<KnowledgeNoteGlobalState>;
    local?: Partial<KnowledgeNoteLocalState>;
  }>,
): KnowledgeNoteDocument {
  return KnowledgeNote.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 2, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const KnowledgeNoteController = PHDocumentController.forDocumentModel<
  KnowledgeNotePHState,
  KnowledgeNoteAction
>(KnowledgeNote);
