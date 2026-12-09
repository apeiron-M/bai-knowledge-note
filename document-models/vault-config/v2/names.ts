/**
 * Version 2 of the VaultConfig document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use VaultConfigV2 and
 * DocumentOf<typeof VaultConfigV2> from the model instead.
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
import { VaultConfigV2, vaultConfigUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const VaultConfig = VaultConfigV2;

export const reducer = VaultConfig.reducer;

export const actions = VaultConfig.actions;

export const utils = { ...VaultConfig.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  VaultConfig.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = vaultConfigUpgradeManifest;

export type VaultConfigGlobalState = GlobalStateOf<typeof VaultConfig>;

export type VaultConfigLocalState = LocalStateOf<typeof VaultConfig>;

export type VaultConfigPHState = PHBaseState & {
  global: VaultConfigGlobalState;
  local: VaultConfigLocalState;
};

export type VaultConfigDocument = PHDocument<VaultConfigPHState>;

export const {
  initializeConfig,
  updateDimension,
  updateVocabulary,
  updatePipelineConfig,
  updateMaintenanceThreshold,
  addExtractionCategory,
  toggleExtractionCategory,
  toggleFeature,
} = VaultConfig.actions;

export type InitializeConfigAction = ReturnType<typeof initializeConfig>;

export type UpdateDimensionAction = ReturnType<typeof updateDimension>;

export type UpdateVocabularyAction = ReturnType<typeof updateVocabulary>;

export type UpdatePipelineConfigAction = ReturnType<
  typeof updatePipelineConfig
>;

export type UpdateMaintenanceThresholdAction = ReturnType<
  typeof updateMaintenanceThreshold
>;

export type AddExtractionCategoryAction = ReturnType<
  typeof addExtractionCategory
>;

export type ToggleExtractionCategoryAction = ReturnType<
  typeof toggleExtractionCategory
>;

export type ToggleFeatureAction = ReturnType<typeof toggleFeature>;

export type VaultConfigConfigManagementAction =
  | InitializeConfigAction
  | UpdateDimensionAction
  | UpdateVocabularyAction
  | UpdatePipelineConfigAction
  | UpdateMaintenanceThresholdAction
  | AddExtractionCategoryAction
  | ToggleExtractionCategoryAction
  | ToggleFeatureAction;

export interface VaultConfigConfigManagementOperations {
  initializeConfigOperation: (
    state: VaultConfigGlobalState,
    action: InitializeConfigAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateDimensionOperation: (
    state: VaultConfigGlobalState,
    action: UpdateDimensionAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateVocabularyOperation: (
    state: VaultConfigGlobalState,
    action: UpdateVocabularyAction,
    dispatch?: SignalDispatch,
  ) => void;
  updatePipelineConfigOperation: (
    state: VaultConfigGlobalState,
    action: UpdatePipelineConfigAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateMaintenanceThresholdOperation: (
    state: VaultConfigGlobalState,
    action: UpdateMaintenanceThresholdAction,
    dispatch?: SignalDispatch,
  ) => void;
  addExtractionCategoryOperation: (
    state: VaultConfigGlobalState,
    action: AddExtractionCategoryAction,
    dispatch?: SignalDispatch,
  ) => void;
  toggleExtractionCategoryOperation: (
    state: VaultConfigGlobalState,
    action: ToggleExtractionCategoryAction,
    dispatch?: SignalDispatch,
  ) => void;
  toggleFeatureOperation: (
    state: VaultConfigGlobalState,
    action: ToggleFeatureAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const vaultConfigConfigManagementActions = {
  initializeConfig,
  updateDimension,
  updateVocabulary,
  updatePipelineConfig,
  updateMaintenanceThreshold,
  addExtractionCategory,
  toggleExtractionCategory,
  toggleFeature,
};

export type VaultConfigAction = VaultConfigConfigManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<VaultConfigPHState> = VaultConfig.utils;

export function isVaultConfigDocument(
  document: unknown,
): document is VaultConfigDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsVaultConfigDocument(
  document: unknown,
): asserts document is VaultConfigDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isVaultConfigState(
  state: unknown,
): state is VaultConfigPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsVaultConfigState(
  state: unknown,
): asserts state is VaultConfigPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: VaultConfigGlobalState =
  VaultConfig.utils.createState().global;

export const initialLocalState: VaultConfigLocalState =
  VaultConfig.utils.createState().local;

export function defaultGlobalState(): VaultConfigGlobalState {
  return VaultConfig.utils.createState().global;
}

export function defaultLocalState(): VaultConfigLocalState {
  return VaultConfig.utils.createState().local;
}

export function defaultPHState(): VaultConfigPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<VaultConfigGlobalState>,
): VaultConfigGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<VaultConfigLocalState>,
): VaultConfigLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as VaultConfigLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<VaultConfigGlobalState>,
  localState?: Partial<VaultConfigLocalState>,
): VaultConfigPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createVaultConfigDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<VaultConfigGlobalState>;
    local?: Partial<VaultConfigLocalState>;
  }>,
): VaultConfigDocument {
  return VaultConfig.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 2, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const VaultConfigController = PHDocumentController.forDocumentModel<
  VaultConfigPHState,
  VaultConfigAction
>(VaultConfig);
