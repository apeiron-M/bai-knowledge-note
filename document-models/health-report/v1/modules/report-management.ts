/**
 * The HealthReport report-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddCheckInput,
  GenerateReportInput,
  healthReportModel,
} from "../definition.js";

export const healthReportReportManagement = healthReportModel.module(
  "report-management",
  {
    description: "Health report generation",
    operations: (scopes) => ({
      generateReport: scopes.global({
        description: "Generate a health report",
        input: GenerateReportInput,
        reduce(state, _input, { action }) {
          state.generatedAt = action.input.generatedAt;
          state.generatedBy = action.input.generatedBy || null;
          state.mode = action.input.mode;
          state.overallStatus = action.input.overallStatus;
          state.graphMetrics = action.input.graphMetrics;
          state.recommendations = action.input.recommendations;
          state.checks = [];
        },
      }),
      addCheck: scopes.global({
        description: "Add a health check result",
        input: AddCheckInput,
        reduce(state, _input, { action }) {
          state.checks.push({
            id: action.input.id,
            category: action.input.category,
            status: action.input.status,
            message: action.input.message,
            affectedItems: action.input.affectedItems,
          });
        },
      }),
    }),
  },
);
