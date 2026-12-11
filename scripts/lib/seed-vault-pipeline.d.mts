export const PIECE: string;
export const CONNECTOR: string;
export const DEFAULT_MODEL: string;
export const DEFAULT_LLM_BASE_URL: string;
export const LOCAL_TOKEN: string;
export const WORKFLOW_NAME: string;
export const CONNECTION_NAME: string;
export function settingsFrom(env: NodeJS.ProcessEnv): {
  enabled: boolean;
  openMode: boolean;
  model: string;
  llmBaseUrl: string;
  egress: boolean;
};
export function seedVaultPipeline(options: {
  graphqlUrl: string;
  origin: string;
  markerPath: string;
  env?: NodeJS.ProcessEnv;
  log?: (line: string) => void;
  waitMs?: number;
  force?: boolean;
}): Promise<{ outcome: "skipped" | "exists" | "updated" | "created"; connectionId?: string; workflowId?: string; enabled?: boolean }>;
export type Gql = (query: string, variables?: Record<string, unknown>) => Promise<any>;
export function client(url: string): Gql;
export function readDocument(gql: Gql, idOrSlug: string): Promise<{ id: string; documentType: string; state: any }>;
export function createDocument(gql: Gql, documentType: string, driveId: string, name: string): Promise<string>;
export function execute(gql: Gql, id: string, ops: Array<{ type: string; input: unknown }>): Promise<void>;
