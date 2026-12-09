/**
 * Version 1 of the Derivation document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use DerivationV1 and
 * DocumentOf<typeof DerivationV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const derivationDocumentType = "bai/derivation";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type DerivationSignal = Mutable<
  SourceOf<typeof declared.DerivationSignal>
>;

export type DimensionRationale = Mutable<
  SourceOf<typeof declared.DimensionRationale>
>;

export type ClaimReference = Mutable<SourceOf<typeof declared.ClaimReference>>;

export type FeatureDecision = Mutable<
  SourceOf<typeof declared.FeatureDecision>
>;

export type CoherenceCheck = Mutable<SourceOf<typeof declared.CoherenceCheck>>;

export type ReseedEntry = Mutable<SourceOf<typeof declared.ReseedEntry>>;

export type DerivationState = Mutable<
  SourceOf<typeof declared.DerivationState>
>;

export type InitializeDerivationInput = InputOf<
  typeof declared.InitializeDerivationInput
>;

export type AddSignalInput = InputOf<typeof declared.AddSignalInput>;

export type AddReseedEntryInput = InputOf<typeof declared.AddReseedEntryInput>;

export type UpdateDimensionRationaleInput = InputOf<
  typeof declared.UpdateDimensionRationaleInput
>;

export const DerivationDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(derivationDocumentType),
});

export const DerivationPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.DerivationState.validator,
});

export const DerivationDocumentSchema = z.object({
  header: DerivationDocumentHeaderSchema,
  state: DerivationPHStateSchema,
  initialState: DerivationPHStateSchema,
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

export function AddReseedEntryInputSchema(): z.ZodObject<
  Properties<AddReseedEntryInput>
> {
  return declared.AddReseedEntryInput.validator as unknown as z.ZodObject<
    Properties<AddReseedEntryInput>
  >;
}

export function AddSignalInputSchema(): z.ZodObject<
  Properties<AddSignalInput>
> {
  return declared.AddSignalInput.validator as unknown as z.ZodObject<
    Properties<AddSignalInput>
  >;
}

export function ClaimReferenceSchema(): z.ZodObject<
  Properties<ClaimReference>
> {
  return declared.ClaimReference.validator as unknown as z.ZodObject<
    Properties<ClaimReference>
  >;
}

export function CoherenceCheckSchema(): z.ZodObject<
  Properties<CoherenceCheck>
> {
  return declared.CoherenceCheck.validator as unknown as z.ZodObject<
    Properties<CoherenceCheck>
  >;
}

export function DerivationSignalSchema(): z.ZodObject<
  Properties<DerivationSignal>
> {
  return declared.DerivationSignal.validator as unknown as z.ZodObject<
    Properties<DerivationSignal>
  >;
}

export function DerivationStateSchema(): z.ZodObject<
  Properties<DerivationState>
> {
  return declared.DerivationState.validator as unknown as z.ZodObject<
    Properties<DerivationState>
  >;
}

export function DimensionRationaleSchema(): z.ZodObject<
  Properties<DimensionRationale>
> {
  return declared.DimensionRationale.validator as unknown as z.ZodObject<
    Properties<DimensionRationale>
  >;
}

export function FeatureDecisionSchema(): z.ZodObject<
  Properties<FeatureDecision>
> {
  return declared.FeatureDecision.validator as unknown as z.ZodObject<
    Properties<FeatureDecision>
  >;
}

export function InitializeDerivationInputSchema(): z.ZodObject<
  Properties<InitializeDerivationInput>
> {
  return declared.InitializeDerivationInput.validator as unknown as z.ZodObject<
    Properties<InitializeDerivationInput>
  >;
}

export function ReseedEntrySchema(): z.ZodObject<Properties<ReseedEntry>> {
  return declared.ReseedEntry.validator as unknown as z.ZodObject<
    Properties<ReseedEntry>
  >;
}

export function UpdateDimensionRationaleInputSchema(): z.ZodObject<
  Properties<UpdateDimensionRationaleInput>
> {
  return declared.UpdateDimensionRationaleInput
    .validator as unknown as z.ZodObject<
    Properties<UpdateDimensionRationaleInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
