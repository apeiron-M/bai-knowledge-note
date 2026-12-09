/**
 * Version 1 of the Tension document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use TensionV1 and
 * DocumentOf<typeof TensionV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const tensionDocumentType = "bai/tension";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type TensionStatus = Mutable<SourceOf<typeof declared.TensionStatus>>;

export type TensionState = Mutable<SourceOf<typeof declared.TensionState>>;

export type CreateTensionInput = InputOf<typeof declared.CreateTensionInput>;

export type ResolveTensionInput = InputOf<typeof declared.ResolveTensionInput>;

export type DissolveTensionInput = InputOf<
  typeof declared.DissolveTensionInput
>;

export type AddInvolvedRefInput = InputOf<typeof declared.AddInvolvedRefInput>;

export const TensionDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(tensionDocumentType),
});

export const TensionPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.TensionState.validator,
});

export const TensionDocumentSchema = z.object({
  header: TensionDocumentHeaderSchema,
  state: TensionPHStateSchema,
  initialState: TensionPHStateSchema,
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

export function AddInvolvedRefInputSchema(): z.ZodObject<
  Properties<AddInvolvedRefInput>
> {
  return declared.AddInvolvedRefInput.validator as unknown as z.ZodObject<
    Properties<AddInvolvedRefInput>
  >;
}

export function CreateTensionInputSchema(): z.ZodObject<
  Properties<CreateTensionInput>
> {
  return declared.CreateTensionInput.validator as unknown as z.ZodObject<
    Properties<CreateTensionInput>
  >;
}

export function DissolveTensionInputSchema(): z.ZodObject<
  Properties<DissolveTensionInput>
> {
  return declared.DissolveTensionInput.validator as unknown as z.ZodObject<
    Properties<DissolveTensionInput>
  >;
}

export function ResolveTensionInputSchema(): z.ZodObject<
  Properties<ResolveTensionInput>
> {
  return declared.ResolveTensionInput.validator as unknown as z.ZodObject<
    Properties<ResolveTensionInput>
  >;
}

export function TensionStateSchema(): z.ZodObject<Properties<TensionState>> {
  return declared.TensionState.validator as unknown as z.ZodObject<
    Properties<TensionState>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const TensionStatusSchema = declared.TensionStatus
  .validator as unknown as z.ZodEnum<{ [K in TensionStatus]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
