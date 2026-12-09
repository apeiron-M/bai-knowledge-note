/**
 * Version 1 of the ScopeOfWork document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The model and what reads it, from ../family.ts.
 * Written by ph migrate. New code can use ScopeOfWorkV1 and
 * DocumentOf<typeof ScopeOfWorkV1> from the model instead.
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
import { ScopeOfWorkV1, scopeOfWorkUpgradeManifest } from "../family.js";
import * as customUtils from "./utils.js";

export const ScopeOfWork = ScopeOfWorkV1;

export const reducer = ScopeOfWork.reducer;

export const actions = ScopeOfWork.actions;

export const utils = { ...ScopeOfWork.utils, ...customUtils };

/**
 * The stored specification, as the generated code exported it: the model's
 * documentModel.global without the base state that object also carries.
 */
const { id, name, author, extension, description, specifications } =
  ScopeOfWork.documentModel.global;
export const documentModel = {
  id,
  name,
  author,
  extension,
  description,
  specifications,
};

export const { supportedVersions, latestVersion } = scopeOfWorkUpgradeManifest;

export type ScopeOfWorkGlobalState = GlobalStateOf<typeof ScopeOfWork>;

export type ScopeOfWorkLocalState = LocalStateOf<typeof ScopeOfWork>;

export type ScopeOfWorkPHState = PHBaseState & {
  global: ScopeOfWorkGlobalState;
  local: ScopeOfWorkLocalState;
};

export type ScopeOfWorkDocument = PHDocument<ScopeOfWorkPHState>;

export const {
  editScopeOfWork,
  addDeliverable,
  removeDeliverable,
  editDeliverable,
  setDeliverableProgress,
  addKeyResult,
  removeKeyResult,
  editKeyResult,
  setDeliverableBudgetAnchorProject,
  linkDeliverableGoal,
  addRoadmap,
  removeRoadmap,
  editRoadmap,
  addMilestone,
  removeMilestone,
  editMilestone,
  addCoordinator,
  removeCoordinator,
  addMilestoneDeliverable,
  removeMilestoneDeliverable,
  editDeliverablesSet,
  addDeliverableInSet,
  removeDeliverableInSet,
  addAgent,
  removeAgent,
  editAgent,
  addProject,
  updateProject,
  updateProjectOwner,
  removeProject,
  setProjectMargin,
  setProjectTotalBudget,
  addProjectDeliverable,
  removeProjectDeliverable,
  setProjectExpenditure,
  linkProjectWbs,
  addProjectKnowledgeRef,
  removeProjectKnowledgeRef,
  setProjectReferences,
} = ScopeOfWork.actions;

export type EditScopeOfWorkAction = ReturnType<typeof editScopeOfWork>;

export type AddDeliverableAction = ReturnType<typeof addDeliverable>;

export type RemoveDeliverableAction = ReturnType<typeof removeDeliverable>;

export type EditDeliverableAction = ReturnType<typeof editDeliverable>;

export type SetDeliverableProgressAction = ReturnType<
  typeof setDeliverableProgress
>;

export type AddKeyResultAction = ReturnType<typeof addKeyResult>;

export type RemoveKeyResultAction = ReturnType<typeof removeKeyResult>;

export type EditKeyResultAction = ReturnType<typeof editKeyResult>;

export type SetDeliverableBudgetAnchorProjectAction = ReturnType<
  typeof setDeliverableBudgetAnchorProject
>;

export type LinkDeliverableGoalAction = ReturnType<typeof linkDeliverableGoal>;

export type AddRoadmapAction = ReturnType<typeof addRoadmap>;

export type RemoveRoadmapAction = ReturnType<typeof removeRoadmap>;

export type EditRoadmapAction = ReturnType<typeof editRoadmap>;

export type AddMilestoneAction = ReturnType<typeof addMilestone>;

export type RemoveMilestoneAction = ReturnType<typeof removeMilestone>;

export type EditMilestoneAction = ReturnType<typeof editMilestone>;

export type AddCoordinatorAction = ReturnType<typeof addCoordinator>;

export type RemoveCoordinatorAction = ReturnType<typeof removeCoordinator>;

export type AddMilestoneDeliverableAction = ReturnType<
  typeof addMilestoneDeliverable
>;

export type RemoveMilestoneDeliverableAction = ReturnType<
  typeof removeMilestoneDeliverable
>;

export type EditDeliverablesSetAction = ReturnType<typeof editDeliverablesSet>;

export type AddDeliverableInSetAction = ReturnType<typeof addDeliverableInSet>;

export type RemoveDeliverableInSetAction = ReturnType<
  typeof removeDeliverableInSet
>;

export type AddAgentAction = ReturnType<typeof addAgent>;

export type RemoveAgentAction = ReturnType<typeof removeAgent>;

export type EditAgentAction = ReturnType<typeof editAgent>;

export type AddProjectAction = ReturnType<typeof addProject>;

export type UpdateProjectAction = ReturnType<typeof updateProject>;

export type UpdateProjectOwnerAction = ReturnType<typeof updateProjectOwner>;

export type RemoveProjectAction = ReturnType<typeof removeProject>;

export type SetProjectMarginAction = ReturnType<typeof setProjectMargin>;

export type SetProjectTotalBudgetAction = ReturnType<
  typeof setProjectTotalBudget
>;

export type AddProjectDeliverableAction = ReturnType<
  typeof addProjectDeliverable
>;

export type RemoveProjectDeliverableAction = ReturnType<
  typeof removeProjectDeliverable
>;

export type SetProjectExpenditureAction = ReturnType<
  typeof setProjectExpenditure
>;

export type LinkProjectWbsAction = ReturnType<typeof linkProjectWbs>;

export type AddProjectKnowledgeRefAction = ReturnType<
  typeof addProjectKnowledgeRef
>;

export type RemoveProjectKnowledgeRefAction = ReturnType<
  typeof removeProjectKnowledgeRef
>;

export type SetProjectReferencesAction = ReturnType<
  typeof setProjectReferences
>;

export type ScopeOfWorkScopeOfWorkAction = EditScopeOfWorkAction;

export interface ScopeOfWorkScopeOfWorkOperations {
  editScopeOfWorkOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditScopeOfWorkAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkScopeOfWorkActions = { editScopeOfWork };

export type ScopeOfWorkDeliverablesAction =
  | AddDeliverableAction
  | RemoveDeliverableAction
  | EditDeliverableAction
  | SetDeliverableProgressAction
  | AddKeyResultAction
  | RemoveKeyResultAction
  | EditKeyResultAction
  | SetDeliverableBudgetAnchorProjectAction
  | LinkDeliverableGoalAction;

export interface ScopeOfWorkDeliverablesOperations {
  addDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  editDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  setDeliverableProgressOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetDeliverableProgressAction,
    dispatch?: SignalDispatch,
  ) => void;
  addKeyResultOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddKeyResultAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeKeyResultOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveKeyResultAction,
    dispatch?: SignalDispatch,
  ) => void;
  editKeyResultOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditKeyResultAction,
    dispatch?: SignalDispatch,
  ) => void;
  setDeliverableBudgetAnchorProjectOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetDeliverableBudgetAnchorProjectAction,
    dispatch?: SignalDispatch,
  ) => void;
  linkDeliverableGoalOperation: (
    state: ScopeOfWorkGlobalState,
    action: LinkDeliverableGoalAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkDeliverablesActions = {
  addDeliverable,
  removeDeliverable,
  editDeliverable,
  setDeliverableProgress,
  addKeyResult,
  removeKeyResult,
  editKeyResult,
  setDeliverableBudgetAnchorProject,
  linkDeliverableGoal,
};

export type ScopeOfWorkRoadmapsAction =
  | AddRoadmapAction
  | RemoveRoadmapAction
  | EditRoadmapAction;

export interface ScopeOfWorkRoadmapsOperations {
  addRoadmapOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddRoadmapAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeRoadmapOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveRoadmapAction,
    dispatch?: SignalDispatch,
  ) => void;
  editRoadmapOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditRoadmapAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkRoadmapsActions = {
  addRoadmap,
  removeRoadmap,
  editRoadmap,
};

export type ScopeOfWorkMilestonesAction =
  | AddMilestoneAction
  | RemoveMilestoneAction
  | EditMilestoneAction
  | AddCoordinatorAction
  | RemoveCoordinatorAction
  | AddMilestoneDeliverableAction
  | RemoveMilestoneDeliverableAction;

export interface ScopeOfWorkMilestonesOperations {
  addMilestoneOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddMilestoneAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeMilestoneOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveMilestoneAction,
    dispatch?: SignalDispatch,
  ) => void;
  editMilestoneOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditMilestoneAction,
    dispatch?: SignalDispatch,
  ) => void;
  addCoordinatorOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddCoordinatorAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeCoordinatorOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveCoordinatorAction,
    dispatch?: SignalDispatch,
  ) => void;
  addMilestoneDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddMilestoneDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeMilestoneDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveMilestoneDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkMilestonesActions = {
  addMilestone,
  removeMilestone,
  editMilestone,
  addCoordinator,
  removeCoordinator,
  addMilestoneDeliverable,
  removeMilestoneDeliverable,
};

export type ScopeOfWorkDeliverablesSetAction =
  | EditDeliverablesSetAction
  | AddDeliverableInSetAction
  | RemoveDeliverableInSetAction;

export interface ScopeOfWorkDeliverablesSetOperations {
  editDeliverablesSetOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditDeliverablesSetAction,
    dispatch?: SignalDispatch,
  ) => void;
  addDeliverableInSetOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddDeliverableInSetAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeDeliverableInSetOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveDeliverableInSetAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkDeliverablesSetActions = {
  editDeliverablesSet,
  addDeliverableInSet,
  removeDeliverableInSet,
};

export type ScopeOfWorkContributorsAction =
  | AddAgentAction
  | RemoveAgentAction
  | EditAgentAction;

export interface ScopeOfWorkContributorsOperations {
  addAgentOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddAgentAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeAgentOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveAgentAction,
    dispatch?: SignalDispatch,
  ) => void;
  editAgentOperation: (
    state: ScopeOfWorkGlobalState,
    action: EditAgentAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkContributorsActions = {
  addAgent,
  removeAgent,
  editAgent,
};

export type ScopeOfWorkProjectsAction =
  | AddProjectAction
  | UpdateProjectAction
  | UpdateProjectOwnerAction
  | RemoveProjectAction
  | SetProjectMarginAction
  | SetProjectTotalBudgetAction
  | AddProjectDeliverableAction
  | RemoveProjectDeliverableAction
  | SetProjectExpenditureAction
  | LinkProjectWbsAction
  | AddProjectKnowledgeRefAction
  | RemoveProjectKnowledgeRefAction
  | SetProjectReferencesAction;

export interface ScopeOfWorkProjectsOperations {
  addProjectOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddProjectAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateProjectOperation: (
    state: ScopeOfWorkGlobalState,
    action: UpdateProjectAction,
    dispatch?: SignalDispatch,
  ) => void;
  updateProjectOwnerOperation: (
    state: ScopeOfWorkGlobalState,
    action: UpdateProjectOwnerAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeProjectOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveProjectAction,
    dispatch?: SignalDispatch,
  ) => void;
  setProjectMarginOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetProjectMarginAction,
    dispatch?: SignalDispatch,
  ) => void;
  setProjectTotalBudgetOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetProjectTotalBudgetAction,
    dispatch?: SignalDispatch,
  ) => void;
  addProjectDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddProjectDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeProjectDeliverableOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveProjectDeliverableAction,
    dispatch?: SignalDispatch,
  ) => void;
  setProjectExpenditureOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetProjectExpenditureAction,
    dispatch?: SignalDispatch,
  ) => void;
  linkProjectWbsOperation: (
    state: ScopeOfWorkGlobalState,
    action: LinkProjectWbsAction,
    dispatch?: SignalDispatch,
  ) => void;
  addProjectKnowledgeRefOperation: (
    state: ScopeOfWorkGlobalState,
    action: AddProjectKnowledgeRefAction,
    dispatch?: SignalDispatch,
  ) => void;
  removeProjectKnowledgeRefOperation: (
    state: ScopeOfWorkGlobalState,
    action: RemoveProjectKnowledgeRefAction,
    dispatch?: SignalDispatch,
  ) => void;
  setProjectReferencesOperation: (
    state: ScopeOfWorkGlobalState,
    action: SetProjectReferencesAction,
    dispatch?: SignalDispatch,
  ) => void;
}

export const scopeOfWorkProjectsActions = {
  addProject,
  updateProject,
  updateProjectOwner,
  removeProject,
  setProjectMargin,
  setProjectTotalBudget,
  addProjectDeliverable,
  removeProjectDeliverable,
  setProjectExpenditure,
  linkProjectWbs,
  addProjectKnowledgeRef,
  removeProjectKnowledgeRef,
  setProjectReferences,
};

export type ScopeOfWorkAction =
  | ScopeOfWorkScopeOfWorkAction
  | ScopeOfWorkDeliverablesAction
  | ScopeOfWorkRoadmapsAction
  | ScopeOfWorkMilestonesAction
  | ScopeOfWorkDeliverablesSetAction
  | ScopeOfWorkContributorsAction
  | ScopeOfWorkProjectsAction;

// Assertion functions need an explicitly typed receiver.
const modelUtils: DocumentModelUtils<ScopeOfWorkPHState> = ScopeOfWork.utils;

export function isScopeOfWorkDocument(
  document: unknown,
): document is ScopeOfWorkDocument {
  return modelUtils.isDocumentOfType(document);
}

export function assertIsScopeOfWorkDocument(
  document: unknown,
): asserts document is ScopeOfWorkDocument {
  modelUtils.assertIsDocumentOfType(document);
}

export function isScopeOfWorkState(
  state: unknown,
): state is ScopeOfWorkPHState {
  return modelUtils.isStateOfType(state);
}

export function assertIsScopeOfWorkState(
  state: unknown,
): asserts state is ScopeOfWorkPHState {
  modelUtils.assertIsStateOfType(state);
}

export const initialGlobalState: ScopeOfWorkGlobalState =
  ScopeOfWork.utils.createState().global;

export const initialLocalState: ScopeOfWorkLocalState =
  ScopeOfWork.utils.createState().local;

export function defaultGlobalState(): ScopeOfWorkGlobalState {
  return ScopeOfWork.utils.createState().global;
}

export function defaultLocalState(): ScopeOfWorkLocalState {
  return ScopeOfWork.utils.createState().local;
}

export function defaultPHState(): ScopeOfWorkPHState {
  return {
    ...defaultBaseState(),
    global: defaultGlobalState(),
    local: defaultLocalState(),
  };
}

export function createGlobalState(
  state?: Partial<ScopeOfWorkGlobalState>,
): ScopeOfWorkGlobalState {
  return { ...defaultGlobalState(), ...(state || {}) };
}

export function createLocalState(
  state?: Partial<ScopeOfWorkLocalState>,
): ScopeOfWorkLocalState {
  return { ...defaultLocalState(), ...(state || {}) } as ScopeOfWorkLocalState;
}

export function createState(
  baseState?: Partial<PHBaseState>,
  globalState?: Partial<ScopeOfWorkGlobalState>,
  localState?: Partial<ScopeOfWorkLocalState>,
): ScopeOfWorkPHState {
  return {
    ...createBaseState(baseState?.auth, baseState?.document),
    global: createGlobalState(globalState),
    local: createLocalState(localState),
  };
}

export function createScopeOfWorkDocument(
  state?: Partial<{
    auth?: Partial<PHAuthState>;
    document?: Partial<PHDocumentState>;
    global?: Partial<ScopeOfWorkGlobalState>;
    local?: Partial<ScopeOfWorkLocalState>;
  }>,
): ScopeOfWorkDocument {
  return ScopeOfWork.utils.createDocument(
    createState(
      createBaseState(state?.auth, { version: 1, ...state?.document }),
      state?.global,
      state?.local,
    ),
  );
}

export const ScopeOfWorkController = PHDocumentController.forDocumentModel<
  ScopeOfWorkPHState,
  ScopeOfWorkAction
>(ScopeOfWork);
