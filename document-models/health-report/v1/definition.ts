/**
 * Version 1 of the HealthReport document model: its metadata, its state
 * types and its operations' inputs. Migrated from the stored specification by
 * ph migrate; with the modules, this file is now the model's source of truth.
 */
import { defineDocumentModel, ph } from "document-model";

export const HealthStatus = ph.enum("HealthStatus", {
  values: ["PASS", "WARN", "FAIL"],
});

export const HealthCategory = ph.enum("HealthCategory", {
  values: [
    "SCHEMA_COMPLIANCE",
    "ORPHAN_DETECTION",
    "LINK_HEALTH",
    "DESCRIPTION_QUALITY",
    "THREE_SPACE_BOUNDARIES",
    "PROCESSING_THROUGHPUT",
    "STALE_NOTES",
    "MOC_COHERENCE",
  ],
});

export const HealthCheck = ph.object("HealthCheck", {
  fields: {
    id: ph.OID({ required: true }),
    category: ph.ref(HealthCategory, { required: true }),
    status: ph.ref(HealthStatus, { required: true }),
    message: ph.String({ required: true }),
    affectedItems: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const GraphMetrics = ph.object("GraphMetrics", {
  fields: {
    noteCount: ph.Int({ required: true }),
    mocCount: ph.Int({ required: true }),
    connectionCount: ph.Int({ required: true }),
    density: ph.Float({ required: true }),
    orphanCount: ph.Int({ required: true }),
    danglingLinkCount: ph.Int({ required: true }),
    mocCoverage: ph.Float({ required: true }),
    averageLinksPerNote: ph.Float({ required: true }),
  },
});

export const HealthReportState = ph.object("HealthReportState", {
  fields: {
    generatedAt: ph.DateTime(),
    generatedBy: ph.String(),
    mode: ph.String(),
    overallStatus: ph.ref(HealthStatus),
    checks: ph.list(ph.ref(HealthCheck, { required: true }), {
      required: true,
    }),
    graphMetrics: ph.ref(GraphMetrics),
    recommendations: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const GraphMetricsInput = ph.input("GraphMetricsInput", {
  fields: {
    noteCount: ph.Int({ required: true }),
    mocCount: ph.Int({ required: true }),
    connectionCount: ph.Int({ required: true }),
    density: ph.Float({ required: true }),
    orphanCount: ph.Int({ required: true }),
    danglingLinkCount: ph.Int({ required: true }),
    mocCoverage: ph.Float({ required: true }),
    averageLinksPerNote: ph.Float({ required: true }),
  },
});

export const GenerateReportInput = ph.input("GenerateReportInput", {
  fields: {
    generatedAt: ph.DateTime({ required: true }),
    generatedBy: ph.String(),
    mode: ph.String({ required: true }),
    overallStatus: ph.ref(HealthStatus, { required: true }),
    graphMetrics: ph.ref(GraphMetricsInput, { required: true }),
    recommendations: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const AddCheckInput = ph.input("AddCheckInput", {
  fields: {
    id: ph.OID({ required: true }),
    category: ph.ref(HealthCategory, { required: true }),
    status: ph.ref(HealthStatus, { required: true }),
    message: ph.String({ required: true }),
    affectedItems: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const healthReportModel = defineDocumentModel({
  id: "bai/health-report",
  name: "HealthReport",
  description:
    "Vault diagnostics — point-in-time health report with graph metrics, check results, and recommendations.",
  extension: "",
  version: 1,
  author: { name: "BAI", website: "https://bai.powerhouse.io/" },

  scopes: {
    global: {
      schema: HealthReportState,
      initialValue: {
        generatedAt: null,
        generatedBy: null,
        mode: null,
        overallStatus: null,
        checks: [],
        graphMetrics: null,
        recommendations: [],
      },
    },
  },
});
