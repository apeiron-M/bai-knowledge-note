/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { KnowledgeNote as documentModel } from "../../document-models/knowledge-note/index.js";

/** Document editor module for the "bai/knowledge-note" document type */
export const KnowledgeNoteEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/knowledge-note"],
  config: {
    id: "knowledge-note-editor",
    name: "KnowledgeNoteEditor",
  },
};
