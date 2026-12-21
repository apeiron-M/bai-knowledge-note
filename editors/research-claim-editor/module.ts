/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { ResearchClaim as documentModel } from "../../document-models/research-claim/index.js";

/** Document editor module for the "bai/research-claim" document type */
export const ResearchClaimEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/research-claim"],
  config: {
    id: "research-claim-editor",
    name: "ResearchClaimEditor",
  },
};
