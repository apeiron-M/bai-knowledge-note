/**
 * Version 1 of the Observation document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use ObservationV1 and
 * DocumentOf<typeof ObservationV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const observationDocumentType = "bai/observation";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type ObservationCategory = Mutable<
  SourceOf<typeof declared.ObservationCategory>
>;

export type ObservationStatus = Mutable<
  SourceOf<typeof declared.ObservationStatus>
>;

export type ObservationState = Mutable<
  SourceOf<typeof declared.ObservationState>
>;

export type CreateObservationInput = InputOf<
  typeof declared.CreateObservationInput
>;

export type PromoteObservationInput = InputOf<
  typeof declared.PromoteObservationInput
>;

export type ImplementObservationInput = InputOf<
  typeof declared.ImplementObservationInput
>;

export type ArchiveObservationInput = InputOf<
  typeof declared.ArchiveObservationInput
>;

export const ObservationDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(observationDocumentType),
});

export const ObservationPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.ObservationState.validator,
});

export const ObservationDocumentSchema = z.object({
  header: ObservationDocumentHeaderSchema,
  state: ObservationPHStateSchema,
  initialState: ObservationPHStateSchema,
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

export function ArchiveObservationInputSchema(): z.ZodObject<
  Properties<ArchiveObservationInput>
> {
  return declared.ArchiveObservationInput.validator as unknown as z.ZodObject<
    Properties<ArchiveObservationInput>
  >;
}

export function CreateObservationInputSchema(): z.ZodObject<
  Properties<CreateObservationInput>
> {
  return declared.CreateObservationInput.validator as unknown as z.ZodObject<
    Properties<CreateObservationInput>
  >;
}

export function ImplementObservationInputSchema(): z.ZodObject<
  Properties<ImplementObservationInput>
> {
  return declared.ImplementObservationInput.validator as unknown as z.ZodObject<
    Properties<ImplementObservationInput>
  >;
}

export function ObservationStateSchema(): z.ZodObject<
  Properties<ObservationState>
> {
  return declared.ObservationState.validator as unknown as z.ZodObject<
    Properties<ObservationState>
  >;
}

export function PromoteObservationInputSchema(): z.ZodObject<
  Properties<PromoteObservationInput>
> {
  return declared.PromoteObservationInput.validator as unknown as z.ZodObject<
    Properties<PromoteObservationInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const ObservationCategorySchema = declared.ObservationCategory
  .validator as unknown as z.ZodEnum<{ [K in ObservationCategory]: K }>;

export const ObservationStatusSchema = declared.ObservationStatus
  .validator as unknown as z.ZodEnum<{ [K in ObservationStatus]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
