import type { Reducer, StateReducer } from "document-model";
import { createReducer, isDocumentAction } from "document-model";
import type { ScopeOfWorkPHState } from "document-models/scope-of-work/v1";
import type {
  AddAgentAction,
  EditAgentAction,
  RemoveAgentAction,
} from "./contributors/actions.js";
import type {
  AddDeliverableInSetAction,
  EditDeliverablesSetAction,
  RemoveDeliverableInSetAction,
} from "./deliverables-set/actions.js";
import type {
  AddDeliverableAction,
  AddKeyResultAction,
  EditDeliverableAction,
  EditKeyResultAction,
  LinkDeliverableGoalAction,
  RemoveDeliverableAction,
  RemoveKeyResultAction,
  SetDeliverableBudgetAnchorProjectAction,
  SetDeliverableProgressAction,
} from "./deliverables/actions.js";
import type {
  AddCoordinatorAction,
  AddMilestoneAction,
  AddMilestoneDeliverableAction,
  EditMilestoneAction,
  RemoveCoordinatorAction,
  RemoveMilestoneAction,
  RemoveMilestoneDeliverableAction,
} from "./milestones/actions.js";
import type {
  AddProjectAction,
  AddProjectDeliverableAction,
  AddProjectKnowledgeRefAction,
  LinkProjectWbsAction,
  RemoveProjectAction,
  RemoveProjectDeliverableAction,
  RemoveProjectKnowledgeRefAction,
  SetProjectExpenditureAction,
  SetProjectMarginAction,
  SetProjectReferencesAction,
  SetProjectTotalBudgetAction,
  UpdateProjectAction,
  UpdateProjectOwnerAction,
} from "./projects/actions.js";
import type {
  AddRoadmapAction,
  EditRoadmapAction,
  RemoveRoadmapAction,
} from "./roadmaps/actions.js";
import type { EditScopeOfWorkAction } from "./scope-of-work/actions.js";

import { scopeOfWorkContributorsOperations } from "../src/reducers/contributors.js";
import { scopeOfWorkDeliverablesSetOperations } from "../src/reducers/deliverables-set.js";
import { scopeOfWorkDeliverablesOperations } from "../src/reducers/deliverables.js";
import { scopeOfWorkMilestonesOperations } from "../src/reducers/milestones.js";
import { scopeOfWorkProjectsOperations } from "../src/reducers/projects.js";
import { scopeOfWorkRoadmapsOperations } from "../src/reducers/roadmaps.js";
import { scopeOfWorkScopeOfWorkOperations } from "../src/reducers/scope-of-work.js";

import {
  AddAgentInputSchema,
  AddCoordinatorInputSchema,
  AddDeliverableInputSchema,
  AddDeliverableInSetInputSchema,
  AddKeyResultInputSchema,
  AddMilestoneDeliverableInputSchema,
  AddMilestoneInputSchema,
  AddProjectDeliverableInputSchema,
  AddProjectInputSchema,
  AddProjectKnowledgeRefInputSchema,
  AddRoadmapInputSchema,
  EditAgentInputSchema,
  EditDeliverableInputSchema,
  EditDeliverablesSetInputSchema,
  EditKeyResultInputSchema,
  EditMilestoneInputSchema,
  EditRoadmapInputSchema,
  EditScopeOfWorkInputSchema,
  LinkDeliverableGoalInputSchema,
  LinkProjectWbsInputSchema,
  RemoveAgentInputSchema,
  RemoveCoordinatorInputSchema,
  RemoveDeliverableInputSchema,
  RemoveDeliverableInSetInputSchema,
  RemoveKeyResultInputSchema,
  RemoveMilestoneDeliverableInputSchema,
  RemoveMilestoneInputSchema,
  RemoveProjectDeliverableInputSchema,
  RemoveProjectInputSchema,
  RemoveProjectKnowledgeRefInputSchema,
  RemoveRoadmapInputSchema,
  SetDeliverableBudgetAnchorProjectInputSchema,
  SetDeliverableProgressInputSchema,
  SetProjectExpenditureInputSchema,
  SetProjectMarginInputSchema,
  SetProjectReferencesInputSchema,
  SetProjectTotalBudgetInputSchema,
  UpdateProjectInputSchema,
  UpdateProjectOwnerInputSchema,
} from "./schema/zod.js";

const schemaMemo = new Map<() => unknown, unknown>();

function memoizedSchema<T>(makeSchema: () => T): T {
  let schema = schemaMemo.get(makeSchema) as T | undefined;
  if (schema === undefined) {
    schema = makeSchema();
    schemaMemo.set(makeSchema, schema);
  }
  return schema;
}

const stateReducer: StateReducer<ScopeOfWorkPHState> = (
  state,
  action,
  dispatch,
) => {
  if (isDocumentAction(action)) {
    return state;
  }
  switch (action.type) {
    case "EDIT_SCOPE_OF_WORK": {
      memoizedSchema(EditScopeOfWorkInputSchema).parse(action.input);

      scopeOfWorkScopeOfWorkOperations.editScopeOfWorkOperation(
        state.global,
        action as EditScopeOfWorkAction,
        dispatch,
      );

      break;
    }

    case "ADD_DELIVERABLE": {
      memoizedSchema(AddDeliverableInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.addDeliverableOperation(
        state.global,
        action as AddDeliverableAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_DELIVERABLE": {
      memoizedSchema(RemoveDeliverableInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.removeDeliverableOperation(
        state.global,
        action as RemoveDeliverableAction,
        dispatch,
      );

      break;
    }

    case "EDIT_DELIVERABLE": {
      memoizedSchema(EditDeliverableInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.editDeliverableOperation(
        state.global,
        action as EditDeliverableAction,
        dispatch,
      );

      break;
    }

    case "SET_DELIVERABLE_PROGRESS": {
      memoizedSchema(SetDeliverableProgressInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.setDeliverableProgressOperation(
        state.global,
        action as SetDeliverableProgressAction,
        dispatch,
      );

      break;
    }

    case "ADD_KEY_RESULT": {
      memoizedSchema(AddKeyResultInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.addKeyResultOperation(
        state.global,
        action as AddKeyResultAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_KEY_RESULT": {
      memoizedSchema(RemoveKeyResultInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.removeKeyResultOperation(
        state.global,
        action as RemoveKeyResultAction,
        dispatch,
      );

      break;
    }

    case "EDIT_KEY_RESULT": {
      memoizedSchema(EditKeyResultInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.editKeyResultOperation(
        state.global,
        action as EditKeyResultAction,
        dispatch,
      );

      break;
    }

    case "SET_DELIVERABLE_BUDGET_ANCHOR_PROJECT": {
      memoizedSchema(SetDeliverableBudgetAnchorProjectInputSchema).parse(
        action.input,
      );

      scopeOfWorkDeliverablesOperations.setDeliverableBudgetAnchorProjectOperation(
        state.global,
        action as SetDeliverableBudgetAnchorProjectAction,
        dispatch,
      );

      break;
    }

    case "LINK_DELIVERABLE_GOAL": {
      memoizedSchema(LinkDeliverableGoalInputSchema).parse(action.input);

      scopeOfWorkDeliverablesOperations.linkDeliverableGoalOperation(
        state.global,
        action as LinkDeliverableGoalAction,
        dispatch,
      );

      break;
    }

    case "ADD_ROADMAP": {
      memoizedSchema(AddRoadmapInputSchema).parse(action.input);

      scopeOfWorkRoadmapsOperations.addRoadmapOperation(
        state.global,
        action as AddRoadmapAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_ROADMAP": {
      memoizedSchema(RemoveRoadmapInputSchema).parse(action.input);

      scopeOfWorkRoadmapsOperations.removeRoadmapOperation(
        state.global,
        action as RemoveRoadmapAction,
        dispatch,
      );

      break;
    }

    case "EDIT_ROADMAP": {
      memoizedSchema(EditRoadmapInputSchema).parse(action.input);

      scopeOfWorkRoadmapsOperations.editRoadmapOperation(
        state.global,
        action as EditRoadmapAction,
        dispatch,
      );

      break;
    }

    case "ADD_MILESTONE": {
      memoizedSchema(AddMilestoneInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.addMilestoneOperation(
        state.global,
        action as AddMilestoneAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_MILESTONE": {
      memoizedSchema(RemoveMilestoneInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.removeMilestoneOperation(
        state.global,
        action as RemoveMilestoneAction,
        dispatch,
      );

      break;
    }

    case "EDIT_MILESTONE": {
      memoizedSchema(EditMilestoneInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.editMilestoneOperation(
        state.global,
        action as EditMilestoneAction,
        dispatch,
      );

      break;
    }

    case "ADD_COORDINATOR": {
      memoizedSchema(AddCoordinatorInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.addCoordinatorOperation(
        state.global,
        action as AddCoordinatorAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_COORDINATOR": {
      memoizedSchema(RemoveCoordinatorInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.removeCoordinatorOperation(
        state.global,
        action as RemoveCoordinatorAction,
        dispatch,
      );

      break;
    }

    case "ADD_MILESTONE_DELIVERABLE": {
      memoizedSchema(AddMilestoneDeliverableInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.addMilestoneDeliverableOperation(
        state.global,
        action as AddMilestoneDeliverableAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_MILESTONE_DELIVERABLE": {
      memoizedSchema(RemoveMilestoneDeliverableInputSchema).parse(action.input);

      scopeOfWorkMilestonesOperations.removeMilestoneDeliverableOperation(
        state.global,
        action as RemoveMilestoneDeliverableAction,
        dispatch,
      );

      break;
    }

    case "EDIT_DELIVERABLES_SET": {
      memoizedSchema(EditDeliverablesSetInputSchema).parse(action.input);

      scopeOfWorkDeliverablesSetOperations.editDeliverablesSetOperation(
        state.global,
        action as EditDeliverablesSetAction,
        dispatch,
      );

      break;
    }

    case "ADD_DELIVERABLE_IN_SET": {
      memoizedSchema(AddDeliverableInSetInputSchema).parse(action.input);

      scopeOfWorkDeliverablesSetOperations.addDeliverableInSetOperation(
        state.global,
        action as AddDeliverableInSetAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_DELIVERABLE_IN_SET": {
      memoizedSchema(RemoveDeliverableInSetInputSchema).parse(action.input);

      scopeOfWorkDeliverablesSetOperations.removeDeliverableInSetOperation(
        state.global,
        action as RemoveDeliverableInSetAction,
        dispatch,
      );

      break;
    }

    case "ADD_AGENT": {
      memoizedSchema(AddAgentInputSchema).parse(action.input);

      scopeOfWorkContributorsOperations.addAgentOperation(
        state.global,
        action as AddAgentAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_AGENT": {
      memoizedSchema(RemoveAgentInputSchema).parse(action.input);

      scopeOfWorkContributorsOperations.removeAgentOperation(
        state.global,
        action as RemoveAgentAction,
        dispatch,
      );

      break;
    }

    case "EDIT_AGENT": {
      memoizedSchema(EditAgentInputSchema).parse(action.input);

      scopeOfWorkContributorsOperations.editAgentOperation(
        state.global,
        action as EditAgentAction,
        dispatch,
      );

      break;
    }

    case "ADD_PROJECT": {
      memoizedSchema(AddProjectInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.addProjectOperation(
        state.global,
        action as AddProjectAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_PROJECT": {
      memoizedSchema(UpdateProjectInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.updateProjectOperation(
        state.global,
        action as UpdateProjectAction,
        dispatch,
      );

      break;
    }

    case "UPDATE_PROJECT_OWNER": {
      memoizedSchema(UpdateProjectOwnerInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.updateProjectOwnerOperation(
        state.global,
        action as UpdateProjectOwnerAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_PROJECT": {
      memoizedSchema(RemoveProjectInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.removeProjectOperation(
        state.global,
        action as RemoveProjectAction,
        dispatch,
      );

      break;
    }

    case "SET_PROJECT_MARGIN": {
      memoizedSchema(SetProjectMarginInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.setProjectMarginOperation(
        state.global,
        action as SetProjectMarginAction,
        dispatch,
      );

      break;
    }

    case "SET_PROJECT_TOTAL_BUDGET": {
      memoizedSchema(SetProjectTotalBudgetInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.setProjectTotalBudgetOperation(
        state.global,
        action as SetProjectTotalBudgetAction,
        dispatch,
      );

      break;
    }

    case "ADD_PROJECT_DELIVERABLE": {
      memoizedSchema(AddProjectDeliverableInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.addProjectDeliverableOperation(
        state.global,
        action as AddProjectDeliverableAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_PROJECT_DELIVERABLE": {
      memoizedSchema(RemoveProjectDeliverableInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.removeProjectDeliverableOperation(
        state.global,
        action as RemoveProjectDeliverableAction,
        dispatch,
      );

      break;
    }

    case "SET_PROJECT_EXPENDITURE": {
      memoizedSchema(SetProjectExpenditureInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.setProjectExpenditureOperation(
        state.global,
        action as SetProjectExpenditureAction,
        dispatch,
      );

      break;
    }

    case "LINK_PROJECT_WBS": {
      memoizedSchema(LinkProjectWbsInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.linkProjectWbsOperation(
        state.global,
        action as LinkProjectWbsAction,
        dispatch,
      );

      break;
    }

    case "ADD_PROJECT_KNOWLEDGE_REF": {
      memoizedSchema(AddProjectKnowledgeRefInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.addProjectKnowledgeRefOperation(
        state.global,
        action as AddProjectKnowledgeRefAction,
        dispatch,
      );

      break;
    }

    case "REMOVE_PROJECT_KNOWLEDGE_REF": {
      memoizedSchema(RemoveProjectKnowledgeRefInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.removeProjectKnowledgeRefOperation(
        state.global,
        action as RemoveProjectKnowledgeRefAction,
        dispatch,
      );

      break;
    }

    case "SET_PROJECT_REFERENCES": {
      memoizedSchema(SetProjectReferencesInputSchema).parse(action.input);

      scopeOfWorkProjectsOperations.setProjectReferencesOperation(
        state.global,
        action as SetProjectReferencesAction,
        dispatch,
      );

      break;
    }

    default:
      return state;
  }
};

export const reducer: Reducer<ScopeOfWorkPHState> = createReducer(stateReducer);
