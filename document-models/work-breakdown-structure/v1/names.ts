/**
 * Version 1 of the Work Breakdown Structure document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use WorkBreakdownStructureV1 and
 * DocumentOf<typeof WorkBreakdownStructureV1> from the model instead.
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
import {
  WorkBreakdownStructureV1,
  workBreakdownStructureUpgradeManifest,
} from "../family.js";
import * as customUtils from "./utils.js";

export const WorkBreakdownStructure = WorkBreakdownStructureV1;

export const reducer = WorkBreakdownStructure.reducer;

export const actions = WorkBreakdownStructure.actions;

export const utils = { ...WorkBreakdownStructure.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  WorkBreakdownStructure.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } =
  workBreakdownStructureUpgradeManifest;

export type WorkBreakdownStructureGlobalState = GlobalStateOf<
  typeof WorkBreakdownStructure
>;

export type WorkBreakdownStructureLocalState = LocalStateOf<
  typeof WorkBreakdownStructure
>;

export type WorkBreakdownStructurePHState = PHBaseState & {
  global: WorkBreakdownStructureGlobalState;
  local: WorkBreakdownStructureLocalState;
};

export type WorkBreakdownStructureDocument =
  PHDocument<WorkBreakdownStructurePHState>;

export const {
  createGoal,
  updateGoalDescription,
  deleteGoal,
  reorder,
  setGoalStatus,
  assignGoal,
  setOutcome,
  addDependencies,
  removeDependencies,
  addNote,
  removeNote,
  setOwner,
  setReferences,
  setProjectRef,
  setSowProjectRef,
} = WorkBreakdownStructure.actions;

export type CreateGoalAction = ReturnType<typeof createGoal>;

export type UpdateGoalDescriptionAction = ReturnType<
  typeof updateGoalDescription
>;

export type DeleteGoalAction = ReturnType<typeof deleteGoal>;

export type ReorderAction = ReturnType<typeof reorder>;

export type SetGoalStatusAction = ReturnType<typeof setGoalStatus>;

export type AssignGoalAction = ReturnType<typeof assignGoal>;

export type SetOutcomeAction = ReturnType<typeof setOutcome>;

export type AddDependenciesAction = ReturnType<typeof addDependencies>;

export type RemoveDependenciesAction = ReturnType<typeof removeDependencies>;

export type AddNoteAction = ReturnType<typeof addNote>;

export type RemoveNoteAction = ReturnType<typeof removeNote>;

export type SetOwnerAction = ReturnType<typeof setOwner>;

export type SetReferencesAction = ReturnType<typeof setReferences>;

export type SetProjectRefAction = ReturnType<typeof setProjectRef>;

export type SetSowProjectRefAction = ReturnType<typeof setSowProjectRef>;

export type WorkBreakdownStructureGoalsAction =
  | CreateGoalAction
  | UpdateGoalDescriptionAction
  | DeleteGoalAction
  | ReorderAction;

export interface WorkBreakdownStructureGoalsOperations {
  createGoalOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: CreateGoalAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateGoalDescriptionOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: UpdateGoalDescriptionAction,
    dispatch?: SignalDispatch,
  ) => void;
  deleteGoalOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: DeleteGoalAction,
    dispatch?: SignalDispatch,
  ) => void;
  reorderOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: ReorderAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const workBreakdownStructureGoalsActions = {
  createGoal,
  updateGoalDescription,
  deleteGoal,
  reorder,
};

export type WorkBreakdownStructureWorkflowAction =
  | SetGoalStatusAction
  | AssignGoalAction
  | SetOutcomeAction
  | AddDependenciesAction
  | RemoveDependenciesAction;

export interface WorkBreakdownStructureWorkflowOperations {
  setGoalStatusOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetGoalStatusAction,
    dispatch?: SignalDispatch,
  ) => void;
  assignGoalOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: AssignGoalAction,
    dispatch?: SignalDispatch,
  ) => void;
  setOutcomeOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetOutcomeAction,
    dispatch?: SignalDispatch,
  ) => void;
  addDependenciesOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: AddDependenciesAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeDependenciesOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: RemoveDependenciesAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const workBreakdownStructureWorkflowActions = {
  setGoalStatus,
  assignGoal,
  setOutcome,
  addDependencies,
  removeDependencies,
};

export type WorkBreakdownStructureDocumentationAction =
  | AddNoteAction
  | RemoveNoteAction
  | SetOwnerAction
  | SetReferencesAction
  | SetProjectRefAction
  | SetSowProjectRefAction;

export interface WorkBreakdownStructureDocumentationOperations {
  addNoteOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: AddNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeNoteOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: RemoveNoteAction,
    dispatch?: SignalDispatch,
  ) => void;
  setOwnerOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetOwnerAction,
    dispatch?: SignalDispatch,
  ) => void;
  setReferencesOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetReferencesAction,
    dispatch?: SignalDispatch,
  ) => void;
  setProjectRefOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetProjectRefAction,
    dispatch?: SignalDispatch,
  ) => void;
  setSowProjectRefOperation: (
    state: WorkBreakdownStructureGlobalState,
    action: SetSowProjectRefAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const workBreakdownStructureDocumentationActions = {
  addNote,
  removeNote,
  setOwner,
  setReferences,
  setProjectRef,
  setSowProjectRef,
};

export type WorkBreakdownStructureAction =
  | WorkBreakdownStructureGoalsAction
  | WorkBreakdownStructureWorkflowAction
  | WorkBreakdownStructureDocumentationAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<WorkBreakdownStructurePHState> =
  WorkBreakdownStructure.utils;

export function isWorkBreakdownStructureDocument(
  document: unknown,
): document is WorkBreakdownStructureDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsWorkBreakdownStructureDocument(
  document: unknown,
): asserts document is WorkBreakdownStructureDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isWorkBreakdownStructureState(
  state: unknown,
): state is WorkBreakdownStructurePHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsWorkBreakdownStructureState(
  state: unknown,
): asserts state is WorkBreakdownStructurePHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: WorkBreakdownStructureGlobalState =
  WorkBreakdownStructure.utils.createState().global;

export const initialLocalState: WorkBreakdownStructureLocalState =
  WorkBreakdownStructure.utils.createState().local;

export function defaultGlobalState(): WorkBreakdownStructureGlobalState {
  return WorkBreakdownStructure.utils.createState().global;
}

export function defaultLocalState(): WorkBreakdownStructureLocalState {
  return WorkBreakdownStructure.utils.createState().local;
}

export function defaultPHState(): WorkBreakdownStructurePHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<WorkBreakdownStructureGlobalState>,
): WorkBreakdownStructureGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<WorkBreakdownStructureLocalState>,
): WorkBreakdownStructureLocalState {
  return {
    ...defaultLocalState(),
    ...(state || {}),
  } as WorkBreakdownStructureLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<WorkBreakdownStructureGlobalState>,
  localState?: Partial<WorkBreakdownStructureLocalState>,
): WorkBreakdownStructurePHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createWorkBreakdownStructureDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<WorkBreakdownStructureGlobalState>;
    local?: Partial<WorkBreakdownStructureLocalState>;
  }>,
): WorkBreakdownStructureDocument {
  return WorkBreakdownStructure.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const WorkBreakdownStructureController =
  PHDocumentController.forDocumentModel<
    WorkBreakdownStructurePHState,
    WorkBreakdownStructureAction
  >(WorkBreakdownStructure);
