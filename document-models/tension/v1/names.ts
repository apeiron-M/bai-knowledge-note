/**
 * Version 1 of the Tension document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use TensionV1 and
 * DocumentOf<typeof TensionV1> from the model instead.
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
import { TensionV1, tensionUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const Tension = TensionV1;

export const reducer = Tension.reducer;

export const actions = Tension.actions;

export const utils = { ...Tension.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  Tension.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = tensionUpgradeManifest;

export type TensionGlobalState = GlobalStateOf<typeof Tension>;

export type TensionLocalState = LocalStateOf<typeof Tension>;

export type TensionPHState = PHBaseState & {
  global: TensionGlobalState;
  local: TensionLocalState;
};

export type TensionDocument = PHDocument<TensionPHState>;

export const {
  createTension,
  resolveTension,
  dissolveTension,
  addInvolvedRef,
} = Tension.actions;

export type CreateTensionAction = ReturnType<typeof createTension>;

export type ResolveTensionAction = ReturnType<typeof resolveTension>;

export type DissolveTensionAction = ReturnType<typeof dissolveTension>;

export type AddInvolvedRefAction = ReturnType<typeof addInvolvedRef>;

export type TensionTensionManagementAction =
  | CreateTensionAction
  | ResolveTensionAction
  | DissolveTensionAction
  | AddInvolvedRefAction;

export interface TensionTensionManagementOperations {
  createTensionOperation: (
    state: TensionGlobalState,
    action: CreateTensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  resolveTensionOperation: (
    state: TensionGlobalState,
    action: ResolveTensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  dissolveTensionOperation: (
    state: TensionGlobalState,
    action: DissolveTensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  addInvolvedRefOperation: (
    state: TensionGlobalState,
    action: AddInvolvedRefAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const tensionTensionManagementActions = {
  createTension,
  resolveTension,
  dissolveTension,
  addInvolvedRef,
};

export type TensionAction = TensionTensionManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<TensionPHState> = Tension.utils;

export function isTensionDocument(
  document: unknown,
): document is TensionDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsTensionDocument(
  document: unknown,
): asserts document is TensionDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isTensionState(state: unknown): state is TensionPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsTensionState(
  state: unknown,
): asserts state is TensionPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: TensionGlobalState =
  Tension.utils.createState().global;

export const initialLocalState: TensionLocalState =
  Tension.utils.createState().local;

export function defaultGlobalState(): TensionGlobalState {
  return Tension.utils.createState().global;
}

export function defaultLocalState(): TensionLocalState {
  return Tension.utils.createState().local;
}

export function defaultPHState(): TensionPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<TensionGlobalState>,
): TensionGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<TensionLocalState>,
): TensionLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as TensionLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<TensionGlobalState>,
  localState?: Partial<TensionLocalState>,
): TensionPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createTensionDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<TensionGlobalState>;
    local?: Partial<TensionLocalState>;
  }>,
): TensionDocument {
  return Tension.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const TensionController = PHDocumentController.forDocumentModel<
  TensionPHState,
  TensionAction
>(Tension);
