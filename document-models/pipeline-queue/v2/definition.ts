/**
 * Version 2 of the PipelineQueue document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const TaskStatus = ph.enum("TaskStatus", {
  values: ["PENDING", "IN_PROGRESS", "BLOCKED", "DONE", "FAILED"],
});

export const LearningCategory = ph.enum("LearningCategory", {
  values: ["FRICTION", "SURPRISE", "METHODOLOGY", "PROCESS_GAP"],
});

export const PhaseLearning = ph.object("PhaseLearning", {
  fields: {
    id: ph.OID({ required: true }),
    category: ph.ref(LearningCategory, { required: true }),
    description: ph.String({ required: true }),
  },
});

export const PhaseHandoff = ph.object("PhaseHandoff", {
  fields: {
    id: ph.OID({ required: true }),
    phase: ph.String({ required: true }),
    workDone: ph.String({ required: true }),
    filesModified: ph.list(ph.String({ required: true }), { required: true }),
    learnings: ph.list(ph.ref(PhaseLearning, { required: true }), {
      required: true,
    }),
    completedAt: ph.DateTime({ required: true }),
    completedBy: ph.String(),
  },
});

export const PipelineTask = ph.object("PipelineTask", {
  fields: {
    id: ph.OID({ required: true }),
    taskType: ph.String({ required: true }),
    status: ph.ref(TaskStatus, { required: true }),
    target: ph.String({ required: true }),
    batchId: ph.String(),
    documentRef: ph.String(),
    currentPhase: ph.String(),
    completedPhases: ph.list(ph.String({ required: true }), { required: true }),
    handoffs: ph.list(ph.ref(PhaseHandoff, { required: true }), {
      required: true,
    }),
    assignedTo: ph.String(),
    createdAt: ph.DateTime({ required: true }),
    updatedAt: ph.DateTime(),
  },
});

export const PhaseOrderEntry = ph.object("PhaseOrderEntry", {
  fields: {
    taskType: ph.String({ required: true }),
    phases: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const PipelineQueueState = ph.object("PipelineQueueState", {
  fields: {
    schemaVersion: ph.Int({ required: true }),
    phaseOrder: ph.list(ph.ref(PhaseOrderEntry, { required: true }), {
      required: true,
    }),
    tasks: ph.list(ph.ref(PipelineTask, { required: true }), {
      required: true,
    }),
    completedCount: ph.Int({ required: true }),
    activeCount: ph.Int({ required: true }),
    lastProcessedAt: ph.DateTime(),
  },
});

export const AddTaskInput = ph.input("AddTaskInput", {
  fields: {
    id: ph.OID({ required: true }),
    taskType: ph.String({ required: true }),
    target: ph.String({ required: true }),
    batchId: ph.String(),
    documentRef: ph.String(),
    currentPhase: ph.String(),
    createdAt: ph.DateTime({ required: true }),
  },
});

export const AssignTaskInput = ph.input("AssignTaskInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    assignedTo: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const PhaseHandoffInput = ph.input("PhaseHandoffInput", {
  fields: {
    id: ph.OID({ required: true }),
    phase: ph.String({ required: true }),
    workDone: ph.String({ required: true }),
    filesModified: ph.list(ph.String({ required: true }), { required: true }),
    completedAt: ph.DateTime({ required: true }),
    completedBy: ph.String(),
  },
});

export const AdvancePhaseInput = ph.input("AdvancePhaseInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    handoff: ph.ref(PhaseHandoffInput, { required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const CompleteTaskInput = ph.input("CompleteTaskInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const FailTaskInput = ph.input("FailTaskInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    reason: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const BlockTaskInput = ph.input("BlockTaskInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    reason: ph.String({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const UnblockTaskInput = ph.input("UnblockTaskInput", {
  fields: {
    taskId: ph.OID({ required: true }),
    updatedAt: ph.DateTime({ required: true }),
  },
});

export const ReconcileCountersInput = ph.input("ReconcileCountersInput", {
  fields: { updatedAt: ph.DateTime({ required: true }) },
});

export const pipelineQueueModel = defineDocumentModel({
  id: "bai/pipeline-queue",
  name: "PipelineQueue",
  description:
    "Processing pipeline state — singleton document per vault tracking tasks through extract, connect, reweave, and verify phases with handoff protocol.",
  extension: "",
  version: 2,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: PipelineQueueState,
      initialValue: {
        schemaVersion: 3,
        phaseOrder: [
          {
            taskType: "claim",
            phases: ["create", "reflect", "reweave", "verify"],
          },
          {
            taskType: "enrichment",
            phases: ["enrich", "reflect", "reweave", "verify"],
          },
        ],
        tasks: [],
        completedCount: 0,
        activeCount: 0,
        lastProcessedAt: null,
      },
    },
  },
});
