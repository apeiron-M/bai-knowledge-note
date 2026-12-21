/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { HealthReport as documentModel } from "../../document-models/health-report/index.js";

/** Document editor module for the "bai/health-report" document type */
export const HealthReportEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/health-report"],
  config: {
    id: "health-report-editor",
    name: "HealthReportEditor",
  },
};
