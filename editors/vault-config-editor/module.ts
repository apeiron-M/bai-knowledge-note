/**
 * WARNING: DO NOT EDIT
 * This file is auto-generated and updated by codegen
 */
import type * as documentModelTypes from "document-model";
import { lazy } from "react";
import type { VaultConfig as documentModel } from "../../document-models/vault-config/index.js";

/** Document editor module for the "bai/vault-config" document type */
export const VaultConfigEditor: documentModelTypes.EditorModule<
  documentModelTypes.DocumentOf<typeof documentModel>,
  documentModelTypes.ActionOf<typeof documentModel>
> = {
  Component: lazy(() => import("./editor.js")),
  documentTypes: ["bai/vault-config"],
  config: {
    id: "vault-config-editor",
    name: "VaultConfigEditor",
  },
};
