/**
 * Version 1 of the HealthReport document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use HealthReportV1 and
 * DocumentOf<typeof HealthReportV1> from the model instead.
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
import { HealthReportV1, healthReportUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const HealthReport = HealthReportV1;

export const reducer = HealthReport.reducer;

export const actions = HealthReport.actions;

export const utils = { ...HealthReport.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  HealthReport.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = healthReportUpgradeManifest;

export type HealthReportGlobalState = GlobalStateOf<typeof HealthReport>;

export type HealthReportLocalState = LocalStateOf<typeof HealthReport>;

export type HealthReportPHState = PHBaseState & {
  global: HealthReportGlobalState;
  local: HealthReportLocalState;
};

export type HealthReportDocument = PHDocument<HealthReportPHState>;

export const { generateReport, addCheck } = HealthReport.actions;

export type GenerateReportAction = ReturnType<typeof generateReport>;

export type AddCheckAction = ReturnType<typeof addCheck>;

export type HealthReportReportManagementAction =
  | GenerateReportAction
  | AddCheckAction;

export interface HealthReportReportManagementOperations {
  generateReportOperation: (
    state: HealthReportGlobalState,
    action: GenerateReportAction,
    dispatch?: SignalDispatch,
  ) => void;
  addCheckOperation: (
    state: HealthReportGlobalState,
    action: AddCheckAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const healthReportReportManagementActions = { generateReport, addCheck };

export type HealthReportAction = HealthReportReportManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<HealthReportPHState> = HealthReport.utils;

export function isHealthReportDocument(
  document: unknown,
): document is HealthReportDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsHealthReportDocument(
  document: unknown,
): asserts document is HealthReportDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isHealthReportState(
  state: unknown,
): state is HealthReportPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsHealthReportState(
  state: unknown,
): asserts state is HealthReportPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: HealthReportGlobalState =
  HealthReport.utils.createState().global;

export const initialLocalState: HealthReportLocalState =
  HealthReport.utils.createState().local;

export function defaultGlobalState(): HealthReportGlobalState {
  return HealthReport.utils.createState().global;
}

export function defaultLocalState(): HealthReportLocalState {
  return HealthReport.utils.createState().local;
}

export function defaultPHState(): HealthReportPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<HealthReportGlobalState>,
): HealthReportGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<HealthReportLocalState>,
): HealthReportLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as HealthReportLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<HealthReportGlobalState>,
  localState?: Partial<HealthReportLocalState>,
): HealthReportPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createHealthReportDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<HealthReportGlobalState>;
    local?: Partial<HealthReportLocalState>;
  }>,
): HealthReportDocument {
  return HealthReport.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const HealthReportController = PHDocumentController.forDocumentModel<
  HealthReportPHState,
  HealthReportAction
>(HealthReport);
