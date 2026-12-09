/**
 * Version 1 of the Work Breakdown Structure document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const GoalStatus = ph.enum("GoalStatus", {
  values: [
    "TODO",
    "IN_PROGRESS",
    "BLOCKED",
    "IN_REVIEW",
    "COMPLETED",
    "WONT_DO",
  ],
});

export const Note = ph.object("Note", {
  fields: {
    id: ph.OID({ required: true }),
    note: ph.String({ required: true }),
    author: ph.String(),
    timestamp: ph.DateTime(),
  },
});

export const Goal = ph.object("Goal", {
  fields: {
    id: ph.OID({ required: true }),
    description: ph.String({ required: true }),
    status: ph.ref(GoalStatus, { required: true }),
    parentId: ph.OID(),
    assignee: ph.String(),
    dependencies: ph.list(ph.OID({ required: true }), { required: true }),
    blockReason: ph.String(),
    outcome: ph.String(),
    notes: ph.list(ph.ref(Note, { required: true }), { required: true }),
  },
});

export const WorkBreakdownStructureState = ph.object(
  "WorkBreakdownStructureState",
  {
    fields: {
      projectRef: ph.PHID(),
      owner: ph.String(),
      goals: ph.list(ph.ref(Goal, { required: true }), { required: true }),
      references: ph.list(ph.URL({ required: true }), { required: true }),
      sowRef: ph.PHID(),
      sowProjectId: ph.OID(),
    },
  },
);

export const CreateGoalInput = ph.input("CreateGoalInput", {
  fields: {
    id: ph.OID({ required: true }),
    description: ph.String({ required: true }),
    parentId: ph.OID(),
    assignee: ph.String(),
    insertBefore: ph.OID(),
  },
});

export const UpdateGoalDescriptionInput = ph.input(
  "UpdateGoalDescriptionInput",
  {
    fields: {
      id: ph.OID({ required: true }),
      description: ph.String({ required: true }),
    },
  },
);

export const DeleteGoalInput = ph.input("DeleteGoalInput", {
  fields: { id: ph.OID({ required: true }) },
});

export const ReorderInput = ph.input("ReorderInput", {
  fields: {
    id: ph.OID({ required: true }),
    parentId: ph.OID(),
    insertBefore: ph.OID(),
  },
});

export const SetGoalStatusInput = ph.input("SetGoalStatusInput", {
  fields: {
    id: ph.OID({ required: true }),
    status: ph.ref(GoalStatus, { required: true }),
    blockReason: ph.String(),
    outcome: ph.String(),
  },
});

export const AssignGoalInput = ph.input("AssignGoalInput", {
  fields: { id: ph.OID({ required: true }), assignee: ph.String() },
});

export const SetOutcomeInput = ph.input("SetOutcomeInput", {
  fields: { id: ph.OID({ required: true }), outcome: ph.String() },
});

export const AddDependenciesInput = ph.input("AddDependenciesInput", {
  fields: {
    id: ph.OID({ required: true }),
    dependencies: ph.list(ph.OID({ required: true }), { required: true }),
  },
});

export const RemoveDependenciesInput = ph.input("RemoveDependenciesInput", {
  fields: {
    id: ph.OID({ required: true }),
    dependencies: ph.list(ph.OID({ required: true }), { required: true }),
  },
});

export const AddNoteInput = ph.input("AddNoteInput", {
  fields: {
    goalId: ph.OID({ required: true }),
    noteId: ph.OID({ required: true }),
    note: ph.String({ required: true }),
    author: ph.String(),
    timestamp: ph.DateTime(),
  },
});

export const RemoveNoteInput = ph.input("RemoveNoteInput", {
  fields: {
    goalId: ph.OID({ required: true }),
    noteId: ph.OID({ required: true }),
  },
});

export const SetOwnerInput = ph.input("SetOwnerInput", {
  fields: { owner: ph.String() },
});

export const SetReferencesInput = ph.input("SetReferencesInput", {
  fields: {
    references: ph.list(ph.URL({ required: true }), { required: true }),
  },
});

export const SetProjectRefInput = ph.input("SetProjectRefInput", {
  fields: { projectRef: ph.PHID() },
});

export const SetSowProjectRefInput = ph.input("SetSowProjectRefInput", {
  fields: { sowRef: ph.PHID(), sowProjectId: ph.OID() },
});

export const workBreakdownStructureModel = defineDocumentModel({
  id: "bai/wbs",
  name: "Work Breakdown Structure",
  description:
    "A hierarchy of goals for a project: statuses, assignees, dependencies, block reasons, outcomes and notes. No automatic cascades — every change is an explicit operation.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "" },

  scopes: {
    global: {
      schema: WorkBreakdownStructureState,
      initialValue: {
        projectRef: null,
        owner: null,
        goals: [],
        references: [],
        sowRef: null,
        sowProjectId: null,
      },
    },
  },
});
