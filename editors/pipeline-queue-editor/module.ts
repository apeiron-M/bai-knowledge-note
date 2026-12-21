/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { PipelineQueue as documentModel } from "../../document-models/pipeline-queue/index.js";

/** Document editor module for the "bai/pipeline-queue" document type */
export const PipelineQueueEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/pipeline-queue"],
  config: {
    id: "pipeline-queue-editor",
    name: "PipelineQueueEditor",
  },
};
