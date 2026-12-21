/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { ScopeOfWork as documentModel } from "../../document-models/scope-of-work/index.js";

/** Document editor module for the "powerhouse/scopeofwork" document type */
export const ScopeOfWork: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["powerhouse/scopeofwork"],
  config: {
    id: "scope-of-work",
    name: "Scope of Work",
  },
};
