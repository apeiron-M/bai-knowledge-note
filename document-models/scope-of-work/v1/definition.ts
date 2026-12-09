/**
 * Version 1 of the ScopeOfWork document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const ScopeOfWorkStatus = ph.enum("ScopeOfWorkStatus", {
  values: [
    "DRAFT",
    "SUBMITTED",
    "IN_PROGRESS",
    "REJECTED",
    "APPROVED",
    "DELIVERED",
    "CANCELED",
  ],
});

export const DeliverableStatus = ph.enum("DeliverableStatus", {
  values: [
    "WONT_DO",
    "DRAFT",
    "TODO",
    "BLOCKED",
    "IN_PROGRESS",
    "DELIVERED",
    "CANCELED",
  ],
});

export const Progress = ph.object("Progress", {
  fields: {
    value: ph.Float(),
    total: ph.Int(),
    completed: ph.Int(),
    done: ph.Boolean(),
  },
});

export const KeyResult = ph.object("KeyResult", {
  fields: {
    id: ph.OID({ required: true }),
    title: ph.String({ required: true }),
    link: ph.String({ required: true }),
  },
});

export const Unit = ph.enum("Unit", { values: ["StoryPoints", "Hours"] });

export const BudgetAnchorProject = ph.object("BudgetAnchorProject", {
  fields: {
    project: ph.OID(),
    unit: ph.ref(Unit),
    unitCost: ph.Float({ required: true }),
    quantity: ph.Float({ required: true }),
    margin: ph.Float({ required: true }),
    marginPinned: ph.Boolean(),
  },
});

export const Deliverable = ph.object("Deliverable", {
  fields: {
    id: ph.OID({ required: true }),
    owner: ph.ID(),
    icon: ph.String(),
    title: ph.String({ required: true }),
    code: ph.String({ required: true }),
    description: ph.String({ required: true }),
    status: ph.ref(DeliverableStatus, { required: true }),
    workProgress: ph.ref(Progress),
    keyResults: ph.list(ph.ref(KeyResult, { required: true }), {
      required: true,
    }),
    budgetAnchor: ph.ref(BudgetAnchorProject),
    goalRef: ph.OID(),
  },
});

export const DeliverableSetStatus = ph.enum("DeliverableSetStatus", {
  values: ["DRAFT", "TODO", "IN_PROGRESS", "FINISHED", "CANCELED"],
});

export const DeliverablesCompleted = ph.object("DeliverablesCompleted", {
  fields: {
    total: ph.Int({ required: true }),
    completed: ph.Int({ required: true }),
  },
});

export const DeliverablesSet = ph.object("DeliverablesSet", {
  fields: {
    deliverables: ph.list(ph.OID({ required: true }), { required: true }),
    status: ph.ref(DeliverableSetStatus, { required: true }),
    progress: ph.ref(Progress, { required: true }),
    deliverablesCompleted: ph.ref(DeliverablesCompleted, { required: true }),
  },
});

export const BudgetType = ph.enum("BudgetType", {
  values: ["CONTINGENCY", "OPEX", "CAPEX", "OVERHEAD"],
});

export const PMCurrency = ph.enum("PMCurrency", {
  values: ["DAI", "USDS", "EUR", "USD"],
});

export const BudgetExpenditure = ph.object("BudgetExpenditure", {
  fields: {
    percentage: ph.Float({ required: true }),
    actuals: ph.Float({ required: true }),
    cap: ph.Float({ required: true }),
  },
});

export const Project = ph.object("Project", {
  fields: {
    id: ph.OID({ required: true }),
    slug: ph.String({ required: true }),
    code: ph.String({ required: true }),
    title: ph.String({ required: true }),
    projectOwner: ph.ID(),
    abstract: ph.String(),
    imageUrl: ph.URL(),
    scope: ph.ref(DeliverablesSet),
    budgetType: ph.ref(BudgetType),
    currency: ph.ref(PMCurrency),
    budget: ph.Float(),
    targetBudget: ph.Float(),
    expenditure: ph.ref(BudgetExpenditure),
    wbsRef: ph.PHID(),
    knowledgeRefs: ph.list(ph.PHID({ required: true }), { required: true }),
    references: ph.list(ph.URL({ required: true }), { required: true }),
  },
});

export const Milestone = ph.object("Milestone", {
  fields: {
    id: ph.OID({ required: true }),
    sequenceCode: ph.String({ required: true }),
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    deliveryTarget: ph.String({ required: true }),
    scope: ph.ref(DeliverablesSet),
    coordinators: ph.list(ph.ID({ required: true }), { required: true }),
    budget: ph.Float(),
  },
});

export const Roadmap = ph.object("Roadmap", {
  fields: {
    id: ph.OID({ required: true }),
    slug: ph.String({ required: true }),
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    milestones: ph.list(ph.ref(Milestone, { required: true }), {
      required: true,
    }),
  },
});

export const Agent = ph.object("Agent", {
  fields: {
    id: ph.PHID({ required: true }),
    name: ph.String({ required: true }),
    icon: ph.URL(),
    description: ph.String(),
  },
});

export const ScopeOfWorkState = ph.object("ScopeOfWorkState", {
  fields: {
    title: ph.String({ required: true }),
    description: ph.String({ required: true }),
    status: ph.ref(ScopeOfWorkStatus, { required: true }),
    deliverables: ph.list(ph.ref(Deliverable, { required: true }), {
      required: true,
    }),
    projects: ph.list(ph.ref(Project, { required: true }), { required: true }),
    roadmaps: ph.list(ph.ref(Roadmap, { required: true }), { required: true }),
    contributors: ph.list(ph.ref(Agent, { required: true }), {
      required: true,
    }),
  },
});

export const ScopeOfWorkStatusInput = ph.enum("ScopeOfWorkStatusInput", {
  values: [
    "DRAFT",
    "SUBMITTED",
    "IN_PROGRESS",
    "REJECTED",
    "APPROVED",
    "DELIVERED",
    "CANCELED",
  ],
});

export const EditScopeOfWorkInput = ph.input("EditScopeOfWorkInput", {
  fields: {
    title: ph.String(),
    description: ph.String(),
    status: ph.ref(ScopeOfWorkStatusInput),
  },
});

export const PMDeliverableStatusInput = ph.enum("PMDeliverableStatusInput", {
  values: [
    "WONT_DO",
    "DRAFT",
    "TODO",
    "BLOCKED",
    "IN_PROGRESS",
    "DELIVERED",
    "CANCELED",
  ],
});

export const AddDeliverableInput = ph.input("AddDeliverableInput", {
  fields: {
    id: ph.OID({ required: true }),
    owner: ph.ID(),
    title: ph.String(),
    code: ph.String(),
    description: ph.String(),
    status: ph.ref(PMDeliverableStatusInput),
  },
});

export const RemoveDeliverableInput = ph.input("RemoveDeliverableInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const EditDeliverableInput = ph.input("EditDeliverableInput", {
  fields: {
    id: ph.OID({ required: true }),
    owner: ph.ID(),
    icon: ph.String(),
    title: ph.String(),
    code: ph.String(),
    description: ph.String(),
    status: ph.ref(PMDeliverableStatusInput),
  },
});

export const StoryPointInput = ph.input("StoryPointInput", {
  fields: {
    total: ph.Int({ required: true }),
    completed: ph.Int({ required: true }),
  },
});

export const ProgressInput = ph.input("ProgressInput", {
  fields: {
    percentage: ph.Float(),
    storyPoints: ph.ref(StoryPointInput),
    done: ph.Boolean(),
  },
});

export const SetDeliverableProgressInput = ph.input(
  "SetDeliverableProgressInput",
  {
    fields: {
      id: ph.OID({ required: true }),
      workProgress: ph.ref(ProgressInput),
    },
  },
);

export const AddKeyResultInput = ph.input("AddKeyResultInput", {
  fields: {
    id: ph.OID({ required: true }),
    deliverableId: ph.OID({ required: true }),
    title: ph.String({ required: true }),
    link: ph.String(),
  },
});

export const RemoveKeyResultInput = ph.input("RemoveKeyResultInput", {
  fields: {
    id: ph.OID({ required: true }),
    deliverableId: ph.OID({ required: true }),
  },
});

export const EditKeyResultInput = ph.input("EditKeyResultInput", {
  fields: {
    id: ph.OID({ required: true }),
    deliverableId: ph.OID({ required: true }),
    title: ph.String(),
    link: ph.URL(),
  },
});

export const SetDeliverableBudgetAnchorProjectInput = ph.input(
  "SetDeliverableBudgetAnchorProjectInput",
  {
    fields: {
      deliverableId: ph.ID({ required: true }),
      project: ph.OID(),
      unit: ph.ref(Unit),
      unitCost: ph.Float(),
      quantity: ph.Float(),
      margin: ph.Float(),
      marginPinned: ph.Boolean(),
    },
  },
);

export const LinkDeliverableGoalInput = ph.input("LinkDeliverableGoalInput", {
  fields: { deliverableId: ph.OID({ required: true }), goalRef: ph.OID() },
});

export const AddRoadmapInput = ph.input("AddRoadmapInput", {
  fields: {
    id: ph.OID({ required: true }),
    title: ph.String({ required: true }),
    slug: ph.String(),
    description: ph.String(),
  },
});

export const RemoveRoadmapInput = ph.input("RemoveRoadmapInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const EditRoadmapInput = ph.input("EditRoadmapInput", {
  fields: {
    id: ph.OID({ required: true }),
    title: ph.String(),
    slug: ph.String(),
    description: ph.String(),
  },
});

export const AddMilestoneInput = ph.input("AddMilestoneInput", {
  fields: {
    id: ph.OID({ required: true }),
    roadmapId: ph.OID({ required: true }),
    sequenceCode: ph.String(),
    title: ph.String(),
    description: ph.String(),
    deliveryTarget: ph.String(),
  },
});

export const RemoveMilestoneInput = ph.input("RemoveMilestoneInput", {
  fields: {
    id: ph.OID({ required: true }),
    roadmapId: ph.OID({ required: true }),
  },
});

export const EditMilestoneInput = ph.input("EditMilestoneInput", {
  fields: {
    id: ph.OID({ required: true }),
    roadmapId: ph.OID({ required: true }),
    sequenceCode: ph.String(),
    title: ph.String(),
    description: ph.String(),
    deliveryTarget: ph.String(),
  },
});

export const AddCoordinatorInput = ph.input("AddCoordinatorInput", {
  fields: {
    id: ph.ID({ required: true }),
    milestoneId: ph.OID({ required: true }),
  },
});

export const RemoveCoordinatorInput = ph.input("RemoveCoordinatorInput", {
  fields: {
    id: ph.ID({ required: true }),
    milestoneId: ph.OID({ required: true }),
  },
});

export const AddMilestoneDeliverableInput = ph.input(
  "AddMilestoneDeliverableInput",
  {
    fields: {
      milestoneId: ph.OID({ required: true }),
      deliverableId: ph.OID({ required: true }),
      title: ph.String({ required: true }),
    },
  },
);

export const RemoveMilestoneDeliverableInput = ph.input(
  "RemoveMilestoneDeliverableInput",
  {
    fields: {
      milestoneId: ph.OID({ required: true }),
      deliverableId: ph.OID({ required: true }),
    },
  },
);

export const DeliverableSetStatusInput = ph.enum("DeliverableSetStatusInput", {
  values: ["DRAFT", "TODO", "IN_PROGRESS", "FINISHED", "CANCELED"],
});

export const DeliverablesCompletedInput = ph.input(
  "DeliverablesCompletedInput",
  {
    fields: {
      total: ph.Int({ required: true }),
      completed: ph.Int({ required: true }),
    },
  },
);

export const EditDeliverablesSetInput = ph.input("EditDeliverablesSetInput", {
  fields: {
    milestoneId: ph.ID(),
    projectId: ph.ID(),
    status: ph.ref(DeliverableSetStatusInput),
    deliverablesCompleted: ph.ref(DeliverablesCompletedInput),
  },
});

export const AddDeliverableInSetInput = ph.input("AddDeliverableInSetInput", {
  fields: {
    milestoneId: ph.ID(),
    projectId: ph.ID(),
    deliverableId: ph.OID({ required: true }),
  },
});

export const RemoveDeliverableInSetInput = ph.input(
  "RemoveDeliverableInSetInput",
  {
    fields: {
      milestoneId: ph.ID(),
      projectId: ph.ID(),
      deliverableId: ph.OID({ required: true }),
    },
  },
);

export const AddAgentInput = ph.input("AddAgentInput", {
  fields: {
    id: ph.PHID({ required: true }),
    name: ph.String({ required: true }),
    icon: ph.URL(),
    description: ph.String(),
  },
});

export const RemoveAgentInput = ph.input("RemoveAgentInput", {
  fields: { id: ph.PHID({ required: true }) },
});

export const EditAgentInput = ph.input("EditAgentInput", {
  fields: {
    id: ph.PHID({ required: true }),
    name: ph.String(),
    icon: ph.URL(),
    description: ph.String(),
  },
});

export const PMBudgetTypeInput = ph.enum("PMBudgetTypeInput", {
  values: ["CONTINGENCY", "OPEX", "CAPEX", "OVERHEAD"],
});

export const PMCurrencyInput = ph.enum("PMCurrencyInput", {
  values: ["DAI", "USDS", "EUR", "USD"],
});

export const AddProjectInput = ph.input("AddProjectInput", {
  fields: {
    id: ph.OID({ required: true }),
    code: ph.String({ required: true }),
    title: ph.String({ required: true }),
    slug: ph.String(),
    projectOwner: ph.ID(),
    abstract: ph.String(),
    imageUrl: ph.URL(),
    budgetType: ph.ref(PMBudgetTypeInput),
    currency: ph.ref(PMCurrencyInput),
    budget: ph.Float(),
  },
});

export const UpdateProjectInput = ph.input("UpdateProjectInput", {
  fields: {
    id: ph.OID({ required: true }),
    code: ph.String(),
    slug: ph.String(),
    title: ph.String(),
    abstract: ph.String(),
    imageUrl: ph.URL(),
    budgetType: ph.ref(PMBudgetTypeInput),
    currency: ph.ref(PMCurrencyInput),
    budget: ph.Float(),
  },
});

export const UpdateProjectOwnerInput = ph.input("UpdateProjectOwnerInput", {
  fields: {
    id: ph.OID({ required: true }),
    projectOwner: ph.ID({ required: true }),
  },
});

export const RemoveProjectInput = ph.input("RemoveProjectInput", {
  fields: { projectId: ph.ID({ required: true }) },
});

export const SetProjectMarginInput = ph.input("SetProjectMarginInput", {
  fields: {
    projectId: ph.OID({ required: true }),
    margin: ph.Float({ required: true }),
  },
});

export const SetProjectTotalBudgetInput = ph.input(
  "SetProjectTotalBudgetInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      totalBudget: ph.Float({ required: true }),
    },
  },
);

export const AddProjectDeliverableInput = ph.input(
  "AddProjectDeliverableInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      deliverableId: ph.ID({ required: true }),
      title: ph.String({ required: true }),
    },
  },
);

export const RemoveProjectDeliverableInput = ph.input(
  "RemoveProjectDeliverableInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      deliverableId: ph.OID({ required: true }),
    },
  },
);

export const SetProjectExpenditureInput = ph.input(
  "SetProjectExpenditureInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      actuals: ph.Float(),
      cap: ph.Float(),
    },
  },
);

export const LinkProjectWbsInput = ph.input("LinkProjectWbsInput", {
  fields: { projectId: ph.OID({ required: true }), wbsRef: ph.PHID() },
});

export const AddProjectKnowledgeRefInput = ph.input(
  "AddProjectKnowledgeRefInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      ref: ph.PHID({ required: true }),
    },
  },
);

export const RemoveProjectKnowledgeRefInput = ph.input(
  "RemoveProjectKnowledgeRefInput",
  {
    fields: {
      projectId: ph.OID({ required: true }),
      ref: ph.PHID({ required: true }),
    },
  },
);

export const SetProjectReferencesInput = ph.input("SetProjectReferencesInput", {
  fields: {
    projectId: ph.OID({ required: true }),
    references: ph.list(ph.URL({ required: true }), { required: true }),
  },
});

export const scopeOfWorkModel = defineDocumentModel({
  id: "powerhouse/scopeofwork",
  name: "ScopeOfWork",
  description:
    "The Scope of Work v2 model defines a structured plan for executing contributor work; on top of deliverables and roadmaps with milestones it now also includes projects as budget anchors for project based budgeting.",
  extension: "",
  version: 1,
  author: { name: "Powerhouse", website: "https://powerhouse.inc" },

  scopes: {
    global: {
      schema: ScopeOfWorkState,
      initialValue: {
        title: "",
        description: "",
        status: "DRAFT",
        deliverables: [],
        projects: [],
        roadmaps: [],
        contributors: [],
      },
    },
  },
});
