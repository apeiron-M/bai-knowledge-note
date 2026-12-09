/**
 * Version 1 of the Work Breakdown Structure document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use WorkBreakdownStructureV1 and
 * DocumentOf<typeof WorkBreakdownStructureV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const workBreakdownStructureDocumentType = "bai/wbs";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type WorkBreakdownStructureState = Mutable<
  SourceOf<typeof declared.WorkBreakdownStructureState>
>;

export type Goal = Mutable<SourceOf<typeof declared.Goal>>;

export type GoalStatus = Mutable<SourceOf<typeof declared.GoalStatus>>;

export type Note = Mutable<SourceOf<typeof declared.Note>>;

export type CreateGoalInput = InputOf<typeof declared.CreateGoalInput>;

export type UpdateGoalDescriptionInput = InputOf<
  typeof declared.UpdateGoalDescriptionInput
>;

export type DeleteGoalInput = InputOf<typeof declared.DeleteGoalInput>;

export type ReorderInput = InputOf<typeof declared.ReorderInput>;

export type SetGoalStatusInput = InputOf<typeof declared.SetGoalStatusInput>;

export type AssignGoalInput = InputOf<typeof declared.AssignGoalInput>;

export type SetOutcomeInput = InputOf<typeof declared.SetOutcomeInput>;

export type AddDependenciesInput = InputOf<
  typeof declared.AddDependenciesInput
>;

export type RemoveDependenciesInput = InputOf<
  typeof declared.RemoveDependenciesInput
>;

export type AddNoteInput = InputOf<typeof declared.AddNoteInput>;

export type RemoveNoteInput = InputOf<typeof declared.RemoveNoteInput>;

export type SetOwnerInput = InputOf<typeof declared.SetOwnerInput>;

export type SetReferencesInput = InputOf<typeof declared.SetReferencesInput>;

export type SetProjectRefInput = InputOf<typeof declared.SetProjectRefInput>;

export type SetSowProjectRefInput = InputOf<
  typeof declared.SetSowProjectRefInput
>;

export const WorkBreakdownStructureDocumentHeaderSchema =
  BaseDocumentHeaderSchema.extend({
    documentType: z.literal(workBreakdownStructureDocumentType),
  });

export const WorkBreakdownStructurePHStateSchema =
  BaseDocumentStateSchema.extend({
    global: declared.WorkBreakdownStructureState.validator,
  });

export const WorkBreakdownStructureDocumentSchema = z.object({
  header: WorkBreakdownStructureDocumentHeaderSchema,
  state: WorkBreakdownStructurePHStateSchema,
  initialState: WorkBreakdownStructurePHStateSchema,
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

export function AddDependenciesInputSchema(): z.ZodObject<
  Properties<AddDependenciesInput>
> {
  return declared.AddDependenciesInput.validator as unknown as z.ZodObject<
    Properties<AddDependenciesInput>
  >;
}

export function AddNoteInputSchema(): z.ZodObject<Properties<AddNoteInput>> {
  return declared.AddNoteInput.validator as unknown as z.ZodObject<
    Properties<AddNoteInput>
  >;
}

export function AssignGoalInputSchema(): z.ZodObject<
  Properties<AssignGoalInput>
> {
  return declared.AssignGoalInput.validator as unknown as z.ZodObject<
    Properties<AssignGoalInput>
  >;
}

export function CreateGoalInputSchema(): z.ZodObject<
  Properties<CreateGoalInput>
> {
  return declared.CreateGoalInput.validator as unknown as z.ZodObject<
    Properties<CreateGoalInput>
  >;
}

export function DeleteGoalInputSchema(): z.ZodObject<
  Properties<DeleteGoalInput>
> {
  return declared.DeleteGoalInput.validator as unknown as z.ZodObject<
    Properties<DeleteGoalInput>
  >;
}

export function GoalSchema(): z.ZodObject<Properties<Goal>> {
  return declared.Goal.validator as unknown as z.ZodObject<Properties<Goal>>;
}

export function NoteSchema(): z.ZodObject<Properties<Note>> {
  return declared.Note.validator as unknown as z.ZodObject<Properties<Note>>;
}

export function RemoveDependenciesInputSchema(): z.ZodObject<
  Properties<RemoveDependenciesInput>
> {
  return declared.RemoveDependenciesInput.validator as unknown as z.ZodObject<
    Properties<RemoveDependenciesInput>
  >;
}

export function RemoveNoteInputSchema(): z.ZodObject<
  Properties<RemoveNoteInput>
> {
  return declared.RemoveNoteInput.validator as unknown as z.ZodObject<
    Properties<RemoveNoteInput>
  >;
}

export function ReorderInputSchema(): z.ZodObject<Properties<ReorderInput>> {
  return declared.ReorderInput.validator as unknown as z.ZodObject<
    Properties<ReorderInput>
  >;
}

export function SetGoalStatusInputSchema(): z.ZodObject<
  Properties<SetGoalStatusInput>
> {
  return declared.SetGoalStatusInput.validator as unknown as z.ZodObject<
    Properties<SetGoalStatusInput>
  >;
}

export function SetOutcomeInputSchema(): z.ZodObject<
  Properties<SetOutcomeInput>
> {
  return declared.SetOutcomeInput.validator as unknown as z.ZodObject<
    Properties<SetOutcomeInput>
  >;
}

export function SetOwnerInputSchema(): z.ZodObject<Properties<SetOwnerInput>> {
  return declared.SetOwnerInput.validator as unknown as z.ZodObject<
    Properties<SetOwnerInput>
  >;
}

export function SetProjectRefInputSchema(): z.ZodObject<
  Properties<SetProjectRefInput>
> {
  return declared.SetProjectRefInput.validator as unknown as z.ZodObject<
    Properties<SetProjectRefInput>
  >;
}

export function SetReferencesInputSchema(): z.ZodObject<
  Properties<SetReferencesInput>
> {
  return declared.SetReferencesInput.validator as unknown as z.ZodObject<
    Properties<SetReferencesInput>
  >;
}

export function SetSowProjectRefInputSchema(): z.ZodObject<
  Properties<SetSowProjectRefInput>
> {
  return declared.SetSowProjectRefInput.validator as unknown as z.ZodObject<
    Properties<SetSowProjectRefInput>
  >;
}

export function UpdateGoalDescriptionInputSchema(): z.ZodObject<
  Properties<UpdateGoalDescriptionInput>
> {
  return declared.UpdateGoalDescriptionInput
    .validator as unknown as z.ZodObject<
    Properties<UpdateGoalDescriptionInput>
  >;
}

export function WorkBreakdownStructureStateSchema(): z.ZodObject<
  Properties<WorkBreakdownStructureState>
> {
  return declared.WorkBreakdownStructureState
    .validator as unknown as z.ZodObject<
    Properties<WorkBreakdownStructureState>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const GoalStatusSchema = declared.GoalStatus
  .validator as unknown as z.ZodEnum<{ [K in GoalStatus]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
