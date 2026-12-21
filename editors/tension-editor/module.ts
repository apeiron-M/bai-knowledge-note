/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { Tension as documentModel } from "../../document-models/tension/index.js";

/** Document editor module for the "bai/tension" document type */
export const TensionEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/tension"],
  config: {
    id: "tension-editor",
    name: "TensionEditor",
  },
};
