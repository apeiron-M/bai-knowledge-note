/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { Moc as documentModel } from "../../document-models/moc/index.js";

/** Document editor module for the "bai/moc" document type */
export const MocEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/moc"],
  config: {
    id: "moc-editor",
    name: "MocEditor",
  },
};
