/**
 * The operation errors of version 1 of powerhouse/scopeofwork.
 * Each operation lists the errors it throws.
 */
import { ph } from "document-model";

export const AgentNotFoundError = ph.error("AgentNotFoundError", {
  code: "AGENT_NOT_FOUND",
  description: "The specified agent was not found",
  template: "Agent with ID ${id} not found",
});

export const ProjectNotFoundError = ph.error("ProjectNotFoundError", {
  code: "PROJECT_NOT_FOUND",
  description: "The specified project was not found",
  template: "Project not found",
});

export const AgentAlreadyExistsError = ph.error("AgentAlreadyExistsError", {
  code: "AGENT_ALREADY_EXISTS",
  description: "An agent with this id already exists",
  template: "Agent with ID ${id} already exists",
});

export const SetDeliverableNotFoundError = ph.error(
  "SetDeliverableNotFoundError",
  {
    code: "SET_DELIVERABLE_NOT_FOUND",
    description: "The deliverable to link into the set was not found",
    template: "Deliverable ${deliverableId} not found",
  },
);

export const DeliverableAlreadyExistsError = ph.error(
  "DeliverableAlreadyExistsError",
  {
    code: "DELIVERABLE_ALREADY_EXISTS",
    description: "A deliverable with this id already exists",
    template: "Deliverable with ID ${id} already exists",
  },
);

export const InvalidProgressError = ph.error("InvalidProgressError", {
  code: "INVALID_PROGRESS",
  description:
    "Percentage must be between 0 and 100; story points must be non-negative with completed not exceeding total",
  template: "Invalid progress value",
});

export const DeliverableClosedError = ph.error("DeliverableClosedError", {
  code: "DELIVERABLE_CLOSED",
  description:
    "Progress cannot be recorded on a CANCELED or WONT_DO deliverable",
  template: "Deliverable ${id} is closed",
});

export const KeyResultAlreadyExistsError = ph.error(
  "KeyResultAlreadyExistsError",
  {
    code: "KEY_RESULT_ALREADY_EXISTS",
    description: "A key result with this id already exists on the deliverable",
    template: "Key result with ID ${id} already exists",
  },
);

export const InvalidBudgetAnchorError = ph.error("InvalidBudgetAnchorError", {
  code: "INVALID_BUDGET_ANCHOR",
  description: "unitCost, quantity and margin must be zero or positive",
  template: "Budget anchor values must be zero or positive",
});

export const DeliverableNotFoundError = ph.error("DeliverableNotFoundError", {
  code: "DELIVERABLE_NOT_FOUND",
  description: "No deliverable with this id exists in the scope of work",
  template: "Deliverable ${deliverableId} not found",
});

export const MilestoneAlreadyExistsError = ph.error(
  "MilestoneAlreadyExistsError",
  {
    code: "MILESTONE_ALREADY_EXISTS",
    description: "A milestone with this id already exists",
    template: "Milestone with ID ${id} already exists",
  },
);

export const MilestoneDeliverableAlreadyExistsError = ph.error(
  "MilestoneDeliverableAlreadyExistsError",
  {
    code: "MILESTONE_DELIVERABLE_ALREADY_EXISTS",
    description: "A deliverable with this id already exists",
    template: "Deliverable with ID ${deliverableId} already exists",
  },
);

export const ProjectAlreadyExistsError = ph.error("ProjectAlreadyExistsError", {
  code: "PROJECT_ALREADY_EXISTS",
  description: "A project with this id already exists",
  template: "Project with ID ${id} already exists",
});

export const InvalidInitialBudgetError = ph.error("InvalidInitialBudgetError", {
  code: "INVALID_INITIAL_BUDGET",
  description: "The initial project budget must be zero or positive",
  template: "Budget must be zero or positive",
});

export const InvalidBudgetUpdateError = ph.error("InvalidBudgetUpdateError", {
  code: "INVALID_BUDGET_UPDATE",
  description: "The project budget must be zero or positive",
  template: "Budget must be zero or positive",
});

export const InvalidProjectMarginError = ph.error("InvalidProjectMarginError", {
  code: "INVALID_PROJECT_MARGIN",
  description: "The margin must be zero or positive",
  template: "Margin must be zero or positive",
});

export const InvalidProjectBudgetError = ph.error("InvalidProjectBudgetError", {
  code: "INVALID_PROJECT_BUDGET",
  description: "The total budget must be zero or positive",
  template: "Total budget must be zero or positive",
});

export const ProjectDeliverableAlreadyExistsError = ph.error(
  "ProjectDeliverableAlreadyExistsError",
  {
    code: "PROJECT_DELIVERABLE_ALREADY_EXISTS",
    description: "A deliverable with this id already exists",
    template: "Deliverable with ID ${deliverableId} already exists",
  },
);

export const InvalidExpenditureError = ph.error("InvalidExpenditureError", {
  code: "INVALID_EXPENDITURE",
  description: "Actuals and cap must be zero or positive",
  template: "Actuals and cap must be zero or positive",
});

export const KnowledgeRefAlreadyExistsError = ph.error(
  "KnowledgeRefAlreadyExistsError",
  {
    code: "KNOWLEDGE_REF_ALREADY_EXISTS",
    description: "The project already cites this knowledge document",
    template: "Project ${projectId} already cites ${ref}",
  },
);

export const KnowledgeRefNotFoundError = ph.error("KnowledgeRefNotFoundError", {
  code: "KNOWLEDGE_REF_NOT_FOUND",
  description: "The project does not cite this knowledge document",
  template: "Project ${projectId} does not cite ${ref}",
});

export const RoadmapAlreadyExistsError = ph.error("RoadmapAlreadyExistsError", {
  code: "ROADMAP_ALREADY_EXISTS",
  description: "A roadmap with this id already exists",
  template: "Roadmap with ID ${id} already exists",
});
