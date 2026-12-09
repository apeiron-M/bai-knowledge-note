/**
 * Version 1 of the Moc document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use MocV1 and
 * DocumentOf<typeof MocV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const mocDocumentType = "bai/moc";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type MocTier = Mutable<SourceOf<typeof declared.MocTier>>;

export type MocEntry = Mutable<SourceOf<typeof declared.MocEntry>>;

export type MocTensionEntry = Mutable<
  SourceOf<typeof declared.MocTensionEntry>
>;

export type MocState = Mutable<SourceOf<typeof declared.MocState>>;

export type CreateMocInput = InputOf<typeof declared.CreateMocInput>;

export type UpdateOrientationInput = InputOf<
  typeof declared.UpdateOrientationInput
>;

export type UpdateDescriptionInput = InputOf<
  typeof declared.UpdateDescriptionInput
>;

export type AddCoreIdeaInput = InputOf<typeof declared.AddCoreIdeaInput>;

export type UpdateCoreIdeaInput = InputOf<typeof declared.UpdateCoreIdeaInput>;

export type RemoveCoreIdeaInput = InputOf<typeof declared.RemoveCoreIdeaInput>;

export type ReorderCoreIdeasInput = InputOf<
  typeof declared.ReorderCoreIdeasInput
>;

export type AddTensionInput = InputOf<typeof declared.AddTensionInput>;

export type RemoveTensionInput = InputOf<typeof declared.RemoveTensionInput>;

export type AddOpenQuestionInput = InputOf<
  typeof declared.AddOpenQuestionInput
>;

export type RemoveOpenQuestionInput = InputOf<
  typeof declared.RemoveOpenQuestionInput
>;

export type AddChildMocInput = InputOf<typeof declared.AddChildMocInput>;

export type RemoveChildMocInput = InputOf<typeof declared.RemoveChildMocInput>;

export type SetMetadataFieldInput = InputOf<
  typeof declared.SetMetadataFieldInput
>;

export const MocDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(mocDocumentType),
});

export const MocPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.MocState.validator,
});

export const MocDocumentSchema = z.object({
  header: MocDocumentHeaderSchema,
  state: MocPHStateSchema,
  initialState: MocPHStateSchema,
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

export function AddChildMocInputSchema(): z.ZodObject<
  Properties<AddChildMocInput>
> {
  return declared.AddChildMocInput.validator as unknown as z.ZodObject<
    Properties<AddChildMocInput>
  >;
}

export function AddCoreIdeaInputSchema(): z.ZodObject<
  Properties<AddCoreIdeaInput>
> {
  return declared.AddCoreIdeaInput.validator as unknown as z.ZodObject<
    Properties<AddCoreIdeaInput>
  >;
}

export function AddOpenQuestionInputSchema(): z.ZodObject<
  Properties<AddOpenQuestionInput>
> {
  return declared.AddOpenQuestionInput.validator as unknown as z.ZodObject<
    Properties<AddOpenQuestionInput>
  >;
}

export function AddTensionInputSchema(): z.ZodObject<
  Properties<AddTensionInput>
> {
  return declared.AddTensionInput.validator as unknown as z.ZodObject<
    Properties<AddTensionInput>
  >;
}

export function CreateMocInputSchema(): z.ZodObject<
  Properties<CreateMocInput>
> {
  return declared.CreateMocInput.validator as unknown as z.ZodObject<
    Properties<CreateMocInput>
  >;
}

export function MocEntrySchema(): z.ZodObject<Properties<MocEntry>> {
  return declared.MocEntry.validator as unknown as z.ZodObject<
    Properties<MocEntry>
  >;
}

export function MocStateSchema(): z.ZodObject<Properties<MocState>> {
  return declared.MocState.validator as unknown as z.ZodObject<
    Properties<MocState>
  >;
}

export function MocTensionEntrySchema(): z.ZodObject<
  Properties<MocTensionEntry>
> {
  return declared.MocTensionEntry.validator as unknown as z.ZodObject<
    Properties<MocTensionEntry>
  >;
}

export function RemoveChildMocInputSchema(): z.ZodObject<
  Properties<RemoveChildMocInput>
> {
  return declared.RemoveChildMocInput.validator as unknown as z.ZodObject<
    Properties<RemoveChildMocInput>
  >;
}

export function RemoveCoreIdeaInputSchema(): z.ZodObject<
  Properties<RemoveCoreIdeaInput>
> {
  return declared.RemoveCoreIdeaInput.validator as unknown as z.ZodObject<
    Properties<RemoveCoreIdeaInput>
  >;
}

export function RemoveOpenQuestionInputSchema(): z.ZodObject<
  Properties<RemoveOpenQuestionInput>
> {
  return declared.RemoveOpenQuestionInput.validator as unknown as z.ZodObject<
    Properties<RemoveOpenQuestionInput>
  >;
}

export function RemoveTensionInputSchema(): z.ZodObject<
  Properties<RemoveTensionInput>
> {
  return declared.RemoveTensionInput.validator as unknown as z.ZodObject<
    Properties<RemoveTensionInput>
  >;
}

export function ReorderCoreIdeasInputSchema(): z.ZodObject<
  Properties<ReorderCoreIdeasInput>
> {
  return declared.ReorderCoreIdeasInput.validator as unknown as z.ZodObject<
    Properties<ReorderCoreIdeasInput>
  >;
}

export function SetMetadataFieldInputSchema(): z.ZodObject<
  Properties<SetMetadataFieldInput>
> {
  return declared.SetMetadataFieldInput.validator as unknown as z.ZodObject<
    Properties<SetMetadataFieldInput>
  >;
}

export function UpdateCoreIdeaInputSchema(): z.ZodObject<
  Properties<UpdateCoreIdeaInput>
> {
  return declared.UpdateCoreIdeaInput.validator as unknown as z.ZodObject<
    Properties<UpdateCoreIdeaInput>
  >;
}

export function UpdateDescriptionInputSchema(): z.ZodObject<
  Properties<UpdateDescriptionInput>
> {
  return declared.UpdateDescriptionInput.validator as unknown as z.ZodObject<
    Properties<UpdateDescriptionInput>
  >;
}

export function UpdateOrientationInputSchema(): z.ZodObject<
  Properties<UpdateOrientationInput>
> {
  return declared.UpdateOrientationInput.validator as unknown as z.ZodObject<
    Properties<UpdateOrientationInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const MocTierSchema = declared.MocTier
  .validator as unknown as z.ZodEnum<{ [K in MocTier]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
