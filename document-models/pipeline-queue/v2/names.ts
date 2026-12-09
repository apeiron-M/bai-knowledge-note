/**
 * Version 2 of the PipelineQueue document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use PipelineQueueV2 and
 * DocumentOf<typeof PipelineQueueV2> from the model instead.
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
import { PipelineQueueV2, pipelineQueueUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const PipelineQueue = PipelineQueueV2;

export const reducer = PipelineQueue.reducer;

export const actions = PipelineQueue.actions;

export const utils = { ...PipelineQueue.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  PipelineQueue.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } =
  pipelineQueueUpgradeManifest;

export type PipelineQueueGlobalState = GlobalStateOf<typeof PipelineQueue>;

export type PipelineQueueLocalState = LocalStateOf<typeof PipelineQueue>;

export type PipelineQueuePHState = PHBaseState & {
  global: PipelineQueueGlobalState;
  local: PipelineQueueLocalState;
};

export type PipelineQueueDocument = PHDocument<PipelineQueuePHState>;

export const {
  addTask,
  assignTask,
  advancePhase,
  completeTask,
  failTask,
  blockTask,
  unblockTask,
  reconcileCounters,
} = PipelineQueue.actions;

export type AddTaskAction = ReturnType<typeof addTask>;

export type AssignTaskAction = ReturnType<typeof assignTask>;

export type AdvancePhaseAction = ReturnType<typeof advancePhase>;

export type CompleteTaskAction = ReturnType<typeof completeTask>;

export type FailTaskAction = ReturnType<typeof failTask>;

export type BlockTaskAction = ReturnType<typeof blockTask>;

export type UnblockTaskAction = ReturnType<typeof unblockTask>;

export type ReconcileCountersAction = ReturnType<typeof reconcileCounters>;

export type PipelineQueueQueueManagementAction =
  | AddTaskAction
  | AssignTaskAction
  | AdvancePhaseAction
  | CompleteTaskAction
  | FailTaskAction
  | BlockTaskAction
  | UnblockTaskAction
  | ReconcileCountersAction;

export interface PipelineQueueQueueManagementOperations {
  addTaskOperation: (
    state: PipelineQueueGlobalState,
    action: AddTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  assignTaskOperation: (
    state: PipelineQueueGlobalState,
    action: AssignTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  advancePhaseOperation: (
    state: PipelineQueueGlobalState,
    action: AdvancePhaseAction,
    dispatch?: SignalDispatch,
  ) => void;
  completeTaskOperation: (
    state: PipelineQueueGlobalState,
    action: CompleteTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  failTaskOperation: (
    state: PipelineQueueGlobalState,
    action: FailTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  blockTaskOperation: (
    state: PipelineQueueGlobalState,
    action: BlockTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  unblockTaskOperation: (
    state: PipelineQueueGlobalState,
    action: UnblockTaskAction,
    dispatch?: SignalDispatch,
  ) => void;
  reconcileCountersOperation: (
    state: PipelineQueueGlobalState,
    action: ReconcileCountersAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const pipelineQueueQueueManagementActions = {
  addTask,
  assignTask,
  advancePhase,
  completeTask,
  failTask,
  blockTask,
  unblockTask,
  reconcileCounters,
};

export type PipelineQueueAction = PipelineQueueQueueManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<PipelineQueuePHState> =
  PipelineQueue.utils;

export function isPipelineQueueDocument(
  document: unknown,
): document is PipelineQueueDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsPipelineQueueDocument(
  document: unknown,
): asserts document is PipelineQueueDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isPipelineQueueState(
  state: unknown,
): state is PipelineQueuePHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsPipelineQueueState(
  state: unknown,
): asserts state is PipelineQueuePHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: PipelineQueueGlobalState =
  PipelineQueue.utils.createState().global;

export const initialLocalState: PipelineQueueLocalState =
  PipelineQueue.utils.createState().local;

export function defaultGlobalState(): PipelineQueueGlobalState {
  return PipelineQueue.utils.createState().global;
}

export function defaultLocalState(): PipelineQueueLocalState {
  return PipelineQueue.utils.createState().local;
}

export function defaultPHState(): PipelineQueuePHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<PipelineQueueGlobalState>,
): PipelineQueueGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<PipelineQueueLocalState>,
): PipelineQueueLocalState {
  return {
    ...defaultLocalState(),
    ...(state || {}),
  } as PipelineQueueLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<PipelineQueueGlobalState>,
  localState?: Partial<PipelineQueueLocalState>,
): PipelineQueuePHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createPipelineQueueDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<PipelineQueueGlobalState>;
    local?: Partial<PipelineQueueLocalState>;
  }>,
): PipelineQueueDocument {
  return PipelineQueue.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 2, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const PipelineQueueController = PHDocumentController.forDocumentModel<
  PipelineQueuePHState,
  PipelineQueueAction
>(PipelineQueue);
