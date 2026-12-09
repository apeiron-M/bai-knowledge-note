/**
 * Version 2 of the Source document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use SourceV2 and
 * DocumentOf<typeof SourceV2> from the model instead.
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
import { SourceV2, sourceUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const Source = SourceV2;

export const reducer = Source.reducer;

export const actions = Source.actions;

export const utils = { ...Source.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  Source.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = sourceUpgradeManifest;

export type SourceGlobalState = GlobalStateOf<typeof Source>;

export type SourceLocalState = LocalStateOf<typeof Source>;

export type SourcePHState = PHBaseState & {
  global: SourceGlobalState;
  local: SourceLocalState;
};

export type SourceDocument = PHDocument<SourcePHState>;

export const {
  ingestSource,
  setSourceStatus,
  addExtractedClaim,
  recordExtractionStats,
  removeExtractedClaim,
  attachOriginalFile,
  addAttachment,
  removeAttachment,
} = Source.actions;

export type IngestSourceAction = ReturnType<typeof ingestSource>;

export type SetSourceStatusAction = ReturnType<typeof setSourceStatus>;

export type AddExtractedClaimAction = ReturnType<typeof addExtractedClaim>;

export type RecordExtractionStatsAction = ReturnType<
  typeof recordExtractionStats
>;

export type RemoveExtractedClaimAction = ReturnType<
  typeof removeExtractedClaim
>;

export type AttachOriginalFileAction = ReturnType<typeof attachOriginalFile>;

export type AddAttachmentAction = ReturnType<typeof addAttachment>;

export type RemoveAttachmentAction = ReturnType<typeof removeAttachment>;

export type SourceSourceManagementAction =
  | IngestSourceAction
  | SetSourceStatusAction
  | AddExtractedClaimAction
  | RecordExtractionStatsAction
  | RemoveExtractedClaimAction
  | AttachOriginalFileAction
  | AddAttachmentAction
  | RemoveAttachmentAction;

export interface SourceSourceManagementOperations {
  ingestSourceOperation: (
    state: SourceGlobalState,
    action: IngestSourceAction,
    dispatch?: SignalDispatch,
  ) => void;
  setSourceStatusOperation: (
    state: SourceGlobalState,
    action: SetSourceStatusAction,
    dispatch?: SignalDispatch,
  ) => void;
  addExtractedClaimOperation: (
    state: SourceGlobalState,
    action: AddExtractedClaimAction,
    dispatch?: SignalDispatch,
  ) => void;
  recordExtractionStatsOperation: (
    state: SourceGlobalState,
    action: RecordExtractionStatsAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeExtractedClaimOperation: (
    state: SourceGlobalState,
    action: RemoveExtractedClaimAction,
    dispatch?: SignalDispatch,
  ) => void;
  attachOriginalFileOperation: (
    state: SourceGlobalState,
    action: AttachOriginalFileAction,
    dispatch?: SignalDispatch,
  ) => void;
  addAttachmentOperation: (
    state: SourceGlobalState,
    action: AddAttachmentAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeAttachmentOperation: (
    state: SourceGlobalState,
    action: RemoveAttachmentAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const sourceSourceManagementActions = {
  ingestSource,
  setSourceStatus,
  addExtractedClaim,
  recordExtractionStats,
  removeExtractedClaim,
  attachOriginalFile,
  addAttachment,
  removeAttachment,
};

export type SourceAction = SourceSourceManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<SourcePHState> = Source.utils;

export function isSourceDocument(
  document: unknown,
): document is SourceDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsSourceDocument(
  document: unknown,
): asserts document is SourceDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isSourceState(state: unknown): state is SourcePHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsSourceState(
  state: unknown,
): asserts state is SourcePHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: SourceGlobalState =
  Source.utils.createState().global;

export const initialLocalState: SourceLocalState =
  Source.utils.createState().local;

export function defaultGlobalState(): SourceGlobalState {
  return Source.utils.createState().global;
}

export function defaultLocalState(): SourceLocalState {
  return Source.utils.createState().local;
}

export function defaultPHState(): SourcePHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<SourceGlobalState>,
): SourceGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<SourceLocalState>,
): SourceLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as SourceLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<SourceGlobalState>,
  localState?: Partial<SourceLocalState>,
): SourcePHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createSourceDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<SourceGlobalState>;
    local?: Partial<SourceLocalState>;
  }>,
): SourceDocument {
  return Source.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 2, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const SourceController = PHDocumentController.forDocumentModel<
  SourcePHState,
  SourceAction
>(Source);
