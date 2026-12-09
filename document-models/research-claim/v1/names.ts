/**
 * Version 1 of the ResearchClaim document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use ResearchClaimV1 and
 * DocumentOf<typeof ResearchClaimV1> from the model instead.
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
import { ResearchClaimV1, researchClaimUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const ResearchClaim = ResearchClaimV1;

export const reducer = ResearchClaim.reducer;

export const actions = ResearchClaim.actions;

export const utils = { ...ResearchClaim.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  ResearchClaim.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } =
  researchClaimUpgradeManifest;

export type ResearchClaimGlobalState = GlobalStateOf<typeof ResearchClaim>;

export type ResearchClaimLocalState = LocalStateOf<typeof ResearchClaim>;

export type ResearchClaimPHState = PHBaseState & {
  global: ResearchClaimGlobalState;
  local: ResearchClaimLocalState;
};

export type ResearchClaimDocument = PHDocument<ResearchClaimPHState>;

export const {
  createClaim,
  addResearchConnection,
  removeResearchConnection,
  updateClaimContent,
} = ResearchClaim.actions;

export type CreateClaimAction = ReturnType<typeof createClaim>;

export type AddResearchConnectionAction = ReturnType<
  typeof addResearchConnection
>;

export type RemoveResearchConnectionAction = ReturnType<
  typeof removeResearchConnection
>;

export type UpdateClaimContentAction = ReturnType<typeof updateClaimContent>;

export type ResearchClaimClaimManagementAction =
  | CreateClaimAction
  | AddResearchConnectionAction
  | RemoveResearchConnectionAction
  | UpdateClaimContentAction;

export interface ResearchClaimClaimManagementOperations {
  createClaimOperation: (
    state: ResearchClaimGlobalState,
    action: CreateClaimAction,
    dispatch?: SignalDispatch,
  ) => void;
  addResearchConnectionOperation: (
    state: ResearchClaimGlobalState,
    action: AddResearchConnectionAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeResearchConnectionOperation: (
    state: ResearchClaimGlobalState,
    action: RemoveResearchConnectionAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateClaimContentOperation: (
    state: ResearchClaimGlobalState,
    action: UpdateClaimContentAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const researchClaimClaimManagementActions = {
  createClaim,
  addResearchConnection,
  removeResearchConnection,
  updateClaimContent,
};

export type ResearchClaimAction = ResearchClaimClaimManagementAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<ResearchClaimPHState> =
  ResearchClaim.utils;

export function isResearchClaimDocument(
  document: unknown,
): document is ResearchClaimDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsResearchClaimDocument(
  document: unknown,
): asserts document is ResearchClaimDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isResearchClaimState(
  state: unknown,
): state is ResearchClaimPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsResearchClaimState(
  state: unknown,
): asserts state is ResearchClaimPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: ResearchClaimGlobalState =
  ResearchClaim.utils.createState().global;

export const initialLocalState: ResearchClaimLocalState =
  ResearchClaim.utils.createState().local;

export function defaultGlobalState(): ResearchClaimGlobalState {
  return ResearchClaim.utils.createState().global;
}

export function defaultLocalState(): ResearchClaimLocalState {
  return ResearchClaim.utils.createState().local;
}

export function defaultPHState(): ResearchClaimPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<ResearchClaimGlobalState>,
): ResearchClaimGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<ResearchClaimLocalState>,
): ResearchClaimLocalState {
  return {
    ...defaultLocalState(),
    ...(state || {}),
  } as ResearchClaimLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<ResearchClaimGlobalState>,
  localState?: Partial<ResearchClaimLocalState>,
): ResearchClaimPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createResearchClaimDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<ResearchClaimGlobalState>;
    local?: Partial<ResearchClaimLocalState>;
  }>,
): ResearchClaimDocument {
  return ResearchClaim.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const ResearchClaimController = PHDocumentController.forDocumentModel<
  ResearchClaimPHState,
  ResearchClaimAction
>(ResearchClaim);
