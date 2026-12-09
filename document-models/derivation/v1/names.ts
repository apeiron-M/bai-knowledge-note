/**
 * Version 1 of the Derivation document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use DerivationV1 and
 * DocumentOf<typeof DerivationV1> from the model instead.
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
import { DerivationV1, derivationUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const Derivation = DerivationV1;

export const reducer = Derivation.reducer;

export const actions = Derivation.actions;

export const utils = { ...Derivation.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  Derivation.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = derivationUpgradeManifest;

export type DerivationGlobalState = GlobalStateOf<typeof Derivation>;

export type DerivationLocalState = LocalStateOf<typeof Derivation>;

export type DerivationPHState = PHBaseState & {
  global: DerivationGlobalState;
  local: DerivationLocalState;
};

export type DerivationDocument = PHDocument<DerivationPHState>;

export const {
  initializeDerivation,
  addSignal,
  addReseedEntry,
  updateDimensionRationale,
} = Derivation.actions;

export type InitializeDerivationAction = ReturnType<
  typeof initializeDerivation
>;

export type AddSignalAction = ReturnType<typeof addSignal>;

export type AddReseedEntryAction = ReturnType<typeof addReseedEntry>;

export type UpdateDimensionRationaleAction = ReturnType<
  typeof updateDimensionRationale
>;

export type DerivationDerivationManagementAction =
  | InitializeDerivationAction
  | AddSignalAction
  | AddReseedEntryAction
  | UpdateDimensionRationaleAction;

export interface DerivationDerivationManagementOperations {
  initializeDerivationOperation: (
    state: DerivationGlobalState,
    action: InitializeDerivationAction,
    dispatch?: SignalDispatch,
  ) => void;
  addSignalOperation: (
    state: DerivationGlobalState,
    action: AddSignalAction,
    dispatch?: SignalDispatch,
  ) => void;
  addReseedEntryOperation: (
    state: DerivationGlobalState,
    action: AddReseedEntryAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateDimensionRationaleOperation: (
    state: DerivationGlobalState,
    action: UpdateDimensionRationaleAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const derivationDerivationManagementActions = {
  initializeDerivation,
  addSignal,
  addReseedEntry,
  updateDimensionRationale,
};

export type DerivationAction = DerivationDerivationManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<DerivationPHState> = Derivation.utils;

export function isDerivationDocument(
  document: unknown,
): document is DerivationDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsDerivationDocument(
  document: unknown,
): asserts document is DerivationDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isDerivationState(state: unknown): state is DerivationPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsDerivationState(
  state: unknown,
): asserts state is DerivationPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: DerivationGlobalState =
  Derivation.utils.createState().global;

export const initialLocalState: DerivationLocalState =
  Derivation.utils.createState().local;

export function defaultGlobalState(): DerivationGlobalState {
  return Derivation.utils.createState().global;
}

export function defaultLocalState(): DerivationLocalState {
  return Derivation.utils.createState().local;
}

export function defaultPHState(): DerivationPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<DerivationGlobalState>,
): DerivationGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<DerivationLocalState>,
): DerivationLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as DerivationLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<DerivationGlobalState>,
  localState?: Partial<DerivationLocalState>,
): DerivationPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createDerivationDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<DerivationGlobalState>;
    local?: Partial<DerivationLocalState>;
  }>,
): DerivationDocument {
  return Derivation.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const DerivationController = PHDocumentController.forDocumentModel<
  DerivationPHState,
  DerivationAction
>(Derivation);
