/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { Observation as documentModel } from "../../document-models/observation/index.js";

/** Document editor module for the "bai/observation" document type */
export const ObservationEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/observation"],
  config: {
    id: "observation-editor",
    name: "ObservationEditor",
  },
};
