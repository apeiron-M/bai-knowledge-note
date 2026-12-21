/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { Source as documentModel } from "../../document-models/source/index.js";

/** Document editor module for the "bai/source" document type */
export const SourceEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/source"],
  config: {
    id: "source-editor",
    name: "SourceEditor",
  },
};
