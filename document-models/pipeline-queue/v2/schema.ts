/**
 * Version 2 of the PipelineQueue document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use PipelineQueueV2 and
 * DocumentOf<typeof PipelineQueueV2> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const pipelineQueueDocumentType = "bai/pipeline-queue";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type TaskStatus = Mutable<SourceOf<typeof declared.TaskStatus>>;

export type LearningCategory = Mutable<
  SourceOf<typeof declared.LearningCategory>
>;

export type PhaseLearning = Mutable<SourceOf<typeof declared.PhaseLearning>>;

export type PhaseHandoff = Mutable<SourceOf<typeof declared.PhaseHandoff>>;

export type PipelineTask = Mutable<SourceOf<typeof declared.PipelineTask>>;

export type PhaseOrderEntry = Mutable<
  SourceOf<typeof declared.PhaseOrderEntry>
>;

export type PipelineQueueState = Mutable<
  SourceOf<typeof declared.PipelineQueueState>
>;

export type AddTaskInput = InputOf<typeof declared.AddTaskInput>;

export type AssignTaskInput = InputOf<typeof declared.AssignTaskInput>;

export type PhaseHandoffInput = InputOf<typeof declared.PhaseHandoffInput>;

export type AdvancePhaseInput = InputOf<typeof declared.AdvancePhaseInput>;

export type CompleteTaskInput = InputOf<typeof declared.CompleteTaskInput>;

export type FailTaskInput = InputOf<typeof declared.FailTaskInput>;

export type BlockTaskInput = InputOf<typeof declared.BlockTaskInput>;

export type UnblockTaskInput = InputOf<typeof declared.UnblockTaskInput>;

export type ReconcileCountersInput = InputOf<
  typeof declared.ReconcileCountersInput
>;

export const PipelineQueueDocumentHeaderSchema =
  BaseDocumentHeaderSchema.extend({
    documentType: z.literal(pipelineQueueDocumentType),
  });

export const PipelineQueuePHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.PipelineQueueState.validator,
});

export const PipelineQueueDocumentSchema = z.object({
  header: PipelineQueueDocumentHeaderSchema,
  state: PipelineQueuePHStateSchema,
  initialState: PipelineQueuePHStateSchema,
});

export type Maybe<T> = T | null | undefined;

export type InputMaybe<T> = T | null | undefined;

export type Exact<T extends { [key: string]: unknown }> = {
  [K in keyof T]: T[K];
};

export type MakeOptional<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]?: Maybe<T[SubKey]>;
};

export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]: Maybe<T[SubKey]>;
};

export type MakeEmpty<
  T extends { [key: string]: unknown },
  K extends keyof T,
> = { [_ in K]?: never };

export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };

export type Scalars = {
  ID: { input: string; output: string };
  String: { input: string; output: string };
  Boolean: { input: boolean; output: boolean };
  Int: { input: number; output: number };
  Float: { input: number; output: number };
  Address: { input: `${string}:0x${string}`; output: `${string}:0x${string}` };
  Amount: {
    input: { unit?: string; value?: number };
    output: { unit?: string; value?: number };
  };
  Amount_Crypto: {
    input: { unit: string; value: string };
    output: { unit: string; value: string };
  };
  Amount_Currency: {
    input: { unit: string; value: string };
    output: { unit: string; value: string };
  };
  Amount_Fiat: {
    input: { unit: string; value: number };
    output: { unit: string; value: number };
  };
  Amount_Money: { input: number; output: number };
  Amount_Percentage: { input: number; output: number };
  Amount_Tokens: { input: number; output: number };
  AttachmentRef: {
    input: `attachment://v${number}:${string}`;
    output: `attachment://v${number}:${string}`;
  };
  Currency: { input: string; output: string };
  Date: { input: string; output: string };
  DateTime: { input: string; output: string };
  EmailAddress: { input: string; output: string };
  EthereumAddress: { input: string; output: string };
  OID: { input: string; output: string };
  OLabel: { input: string; output: string };
  PHID: { input: string; output: string };
  URL: { input: string; output: string };
  Unknown: { input: unknown; output: unknown };
  Upload: { input: File; output: File };
};

export function AddTaskInputSchema(): z.ZodObject<Properties<AddTaskInput>> {
  return declared.AddTaskInput.validator as unknown as z.ZodObject<
    Properties<AddTaskInput>
  >;
}

export function AdvancePhaseInputSchema(): z.ZodObject<
  Properties<AdvancePhaseInput>
> {
  return declared.AdvancePhaseInput.validator as unknown as z.ZodObject<
    Properties<AdvancePhaseInput>
  >;
}

export function AssignTaskInputSchema(): z.ZodObject<
  Properties<AssignTaskInput>
> {
  return declared.AssignTaskInput.validator as unknown as z.ZodObject<
    Properties<AssignTaskInput>
  >;
}

export function BlockTaskInputSchema(): z.ZodObject<
  Properties<BlockTaskInput>
> {
  return declared.BlockTaskInput.validator as unknown as z.ZodObject<
    Properties<BlockTaskInput>
  >;
}

export function CompleteTaskInputSchema(): z.ZodObject<
  Properties<CompleteTaskInput>
> {
  return declared.CompleteTaskInput.validator as unknown as z.ZodObject<
    Properties<CompleteTaskInput>
  >;
}

export function FailTaskInputSchema(): z.ZodObject<Properties<FailTaskInput>> {
  return declared.FailTaskInput.validator as unknown as z.ZodObject<
    Properties<FailTaskInput>
  >;
}

export function PhaseHandoffSchema(): z.ZodObject<Properties<PhaseHandoff>> {
  return declared.PhaseHandoff.validator as unknown as z.ZodObject<
    Properties<PhaseHandoff>
  >;
}

export function PhaseHandoffInputSchema(): z.ZodObject<
  Properties<PhaseHandoffInput>
> {
  return declared.PhaseHandoffInput.validator as unknown as z.ZodObject<
    Properties<PhaseHandoffInput>
  >;
}

export function PhaseLearningSchema(): z.ZodObject<Properties<PhaseLearning>> {
  return declared.PhaseLearning.validator as unknown as z.ZodObject<
    Properties<PhaseLearning>
  >;
}

export function PhaseOrderEntrySchema(): z.ZodObject<
  Properties<PhaseOrderEntry>
> {
  return declared.PhaseOrderEntry.validator as unknown as z.ZodObject<
    Properties<PhaseOrderEntry>
  >;
}

export function PipelineQueueStateSchema(): z.ZodObject<
  Properties<PipelineQueueState>
> {
  return declared.PipelineQueueState.validator as unknown as z.ZodObject<
    Properties<PipelineQueueState>
  >;
}

export function PipelineTaskSchema(): z.ZodObject<Properties<PipelineTask>> {
  return declared.PipelineTask.validator as unknown as z.ZodObject<
    Properties<PipelineTask>
  >;
}

export function ReconcileCountersInputSchema(): z.ZodObject<
  Properties<ReconcileCountersInput>
> {
  return declared.ReconcileCountersInput.validator as unknown as z.ZodObject<
    Properties<ReconcileCountersInput>
  >;
}

export function UnblockTaskInputSchema(): z.ZodObject<
  Properties<UnblockTaskInput>
> {
  return declared.UnblockTaskInput.validator as unknown as z.ZodObject<
    Properties<UnblockTaskInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const LearningCategorySchema = declared.LearningCategory
  .validator as unknown as z.ZodEnum<{ [K in LearningCategory]: K }>;

export const TaskStatusSchema = declared.TaskStatus
  .validator as unknown as z.ZodEnum<{ [K in TaskStatus]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
