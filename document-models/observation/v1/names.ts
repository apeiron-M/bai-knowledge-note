/**
 * Version 1 of the Observation document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use ObservationV1 and
 * DocumentOf<typeof ObservationV1> from the model instead.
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
import { ObservationV1, observationUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const Observation = ObservationV1;

export const reducer = Observation.reducer;

export const actions = Observation.actions;

export const utils = { ...Observation.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  Observation.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = observationUpgradeManifest;

export type ObservationGlobalState = GlobalStateOf<typeof Observation>;

export type ObservationLocalState = LocalStateOf<typeof Observation>;

export type ObservationPHState = PHBaseState & {
  global: ObservationGlobalState;
  local: ObservationLocalState;
};

export type ObservationDocument = PHDocument<ObservationPHState>;

export const {
  createObservation,
  promoteObservation,
  implementObservation,
  archiveObservation,
} = Observation.actions;

export type CreateObservationAction = ReturnType<typeof createObservation>;

export type PromoteObservationAction = ReturnType<typeof promoteObservation>;

export type ImplementObservationAction = ReturnType<
  typeof implementObservation
>;

export type ArchiveObservationAction = ReturnType<typeof archiveObservation>;

export type ObservationObservationManagementAction =
  | CreateObservationAction
  | PromoteObservationAction
  | ImplementObservationAction
  | ArchiveObservationAction;

export interface ObservationObservationManagementOperations {
  createObservationOperation: (
    state: ObservationGlobalState,
    action: CreateObservationAction,
    dispatch?: SignalDispatch,
  ) => void;
  promoteObservationOperation: (
    state: ObservationGlobalState,
    action: PromoteObservationAction,
    dispatch?: SignalDispatch,
  ) => void;
  implementObservationOperation: (
    state: ObservationGlobalState,
    action: ImplementObservationAction,
    dispatch?: SignalDispatch,
  ) => void;
  archiveObservationOperation: (
    state: ObservationGlobalState,
    action: ArchiveObservationAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const observationObservationManagementActions = {
  createObservation,
  promoteObservation,
  implementObservation,
  archiveObservation,
};

export type ObservationAction = ObservationObservationManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<ObservationPHState> = Observation.utils;

export function isObservationDocument(
  document: unknown,
): document is ObservationDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsObservationDocument(
  document: unknown,
): asserts document is ObservationDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isObservationState(
  state: unknown,
): state is ObservationPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsObservationState(
  state: unknown,
): asserts state is ObservationPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: ObservationGlobalState =
  Observation.utils.createState().global;

export const initialLocalState: ObservationLocalState =
  Observation.utils.createState().local;

export function defaultGlobalState(): ObservationGlobalState {
  return Observation.utils.createState().global;
}

export function defaultLocalState(): ObservationLocalState {
  return Observation.utils.createState().local;
}

export function defaultPHState(): ObservationPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<ObservationGlobalState>,
): ObservationGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<ObservationLocalState>,
): ObservationLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as ObservationLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<ObservationGlobalState>,
  localState?: Partial<ObservationLocalState>,
): ObservationPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createObservationDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<ObservationGlobalState>;
    local?: Partial<ObservationLocalState>;
  }>,
): ObservationDocument {
  return Observation.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const ObservationController = PHDocumentController.forDocumentModel<
  ObservationPHState,
  ObservationAction
>(Observation);
