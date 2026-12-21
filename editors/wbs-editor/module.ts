/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { WorkBreakdownStructure as documentModel } from "../../document-models/work-breakdown-structure/index.js";

/** Document editor module for the "bai/wbs" document type */
export const WbsEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/wbs"],
  config: {
    id: "wbs-editor",
    name: "WBS Editor",
  },
};
