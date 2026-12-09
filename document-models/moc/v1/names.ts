/**
 * Version 1 of the Moc document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use MocV1 and
 * DocumentOf<typeof MocV1> from the model instead.
 */
import {
  PHDocumentController,
  createBaseState,
  defaultBaseState,
  type DocumentModelUtils,
  type GlobalStateOf,
  type LocalStateOf,
  type PHAuthState,
  type PHBaseState,
  type PHDocument,
  type PHDocumentState,
  type SignalDispatch,
} from "document-model";
import { MocV1, mocUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const Moc = MocV1;

export const reducer = Moc.reducer;

export const actions = Moc.actions;

export const utils = { ...Moc.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  Moc.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = mocUpgradeManifest;

export type MocGlobalState = GlobalStateOf<typeof Moc>;

export type MocLocalState = LocalStateOf<typeof Moc>;

export type MocPHState = PHBaseState & {
  global: MocGlobalState;
  local: MocLocalState;
};

export type MocDocument = PHDocument<MocPHState>;

export const {
  createMoc,
  updateOrientation,
  updateDescription,
  addCoreIdea,
  updateCoreIdea,
  removeCoreIdea,
  reorderCoreIdeas,
  addTension,
  removeTension,
  addOpenQuestion,
  removeOpenQuestion,
  addChildMoc,
  removeChildMoc,
  setMetadataField,
} = Moc.actions;

export type CreateMocAction = ReturnType<typeof createMoc>;

export type UpdateOrientationAction = ReturnType<typeof updateOrientation>;

export type UpdateDescriptionAction = ReturnType<typeof updateDescription>;

export type AddCoreIdeaAction = ReturnType<typeof addCoreIdea>;

export type UpdateCoreIdeaAction = ReturnType<typeof updateCoreIdea>;

export type RemoveCoreIdeaAction = ReturnType<typeof removeCoreIdea>;

export type ReorderCoreIdeasAction = ReturnType<typeof reorderCoreIdeas>;

export type AddTensionAction = ReturnType<typeof addTension>;

export type RemoveTensionAction = ReturnType<typeof removeTension>;

export type AddOpenQuestionAction = ReturnType<typeof addOpenQuestion>;

export type RemoveOpenQuestionAction = ReturnType<typeof removeOpenQuestion>;

export type AddChildMocAction = ReturnType<typeof addChildMoc>;

export type RemoveChildMocAction = ReturnType<typeof removeChildMoc>;

export type SetMetadataFieldAction = ReturnType<typeof setMetadataField>;

export type MocMocManagementAction =
  | CreateMocAction
  | UpdateOrientationAction
  | UpdateDescriptionAction
  | AddCoreIdeaAction
  | UpdateCoreIdeaAction
  | RemoveCoreIdeaAction
  | ReorderCoreIdeasAction
  | AddTensionAction
  | RemoveTensionAction
  | AddOpenQuestionAction
  | RemoveOpenQuestionAction
  | AddChildMocAction
  | RemoveChildMocAction
  | SetMetadataFieldAction;

export interface MocMocManagementOperations {
  createMocOperation: (
    state: MocGlobalState,
    action: CreateMocAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateOrientationOperation: (
    state: MocGlobalState,
    action: UpdateOrientationAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateDescriptionOperation: (
    state: MocGlobalState,
    action: UpdateDescriptionAction,
    dispatch?: SignalDispatch,
  ) => void;
  addCoreIdeaOperation: (
    state: MocGlobalState,
    action: AddCoreIdeaAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateCoreIdeaOperation: (
    state: MocGlobalState,
    action: UpdateCoreIdeaAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeCoreIdeaOperation: (
    state: MocGlobalState,
    action: RemoveCoreIdeaAction,
    dispatch?: SignalDispatch,
  ) => void;
  reorderCoreIdeasOperation: (
    state: MocGlobalState,
    action: ReorderCoreIdeasAction,
    dispatch?: SignalDispatch,
  ) => void;
  addTensionOperation: (
    state: MocGlobalState,
    action: AddTensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeTensionOperation: (
    state: MocGlobalState,
    action: RemoveTensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  addOpenQuestionOperation: (
    state: MocGlobalState,
    action: AddOpenQuestionAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeOpenQuestionOperation: (
    state: MocGlobalState,
    action: RemoveOpenQuestionAction,
    dispatch?: SignalDispatch,
  ) => void;
  addChildMocOperation: (
    state: MocGlobalState,
    action: AddChildMocAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeChildMocOperation: (
    state: MocGlobalState,
    action: RemoveChildMocAction,
    dispatch?: SignalDispatch,
  ) => void;
  setMetadataFieldOperation: (
    state: MocGlobalState,
    action: SetMetadataFieldAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const mocMocManagementActions = {
  createMoc,
  updateOrientation,
  updateDescription,
  addCoreIdea,
  updateCoreIdea,
  removeCoreIdea,
  reorderCoreIdeas,
  addTension,
  removeTension,
  addOpenQuestion,
  removeOpenQuestion,
  addChildMoc,
  removeChildMoc,
  setMetadataField,
};

export type MocAction = MocMocManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<MocPHState> = Moc.utils;

export function isMocDocument(document: unknown): document is MocDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsMocDocument(
  document: unknown,
): asserts document is MocDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isMocState(state: unknown): state is MocPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsMocState(state: unknown): asserts state is MocPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: MocGlobalState =
  Moc.utils.createState().global;

export const initialLocalState: MocLocalState = Moc.utils.createState().local;

export function defaultGlobalState(): MocGlobalState {
  return Moc.utils.createState().global;
}

export function defaultLocalState(): MocLocalState {
  return Moc.utils.createState().local;
}

export function defaultPHState(): MocPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<MocGlobalState>,
): MocGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<MocLocalState>,
): MocLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as MocLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<MocGlobalState>,
  localState?: Partial<MocLocalState>,
): MocPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createMocDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<MocGlobalState>;
    local?: Partial<MocLocalState>;
  }>,
): MocDocument {
  return Moc.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const MocController = PHDocumentController.forDocumentModel<
  MocPHState,
  MocAction
>(Moc);
