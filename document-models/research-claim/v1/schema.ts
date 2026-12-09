/**
 * Version 1 of the ResearchClaim document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use ResearchClaimV1 and
 * DocumentOf<typeof ResearchClaimV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const researchClaimDocumentType = "bai/research-claim";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type ResearchConnection = Mutable<
  SourceOf<typeof declared.ResearchConnection>
>;

export type ResearchClaimState = Mutable<
  SourceOf<typeof declared.ResearchClaimState>
>;

export type CreateClaimInput = InputOf<typeof declared.CreateClaimInput>;

export type AddResearchConnectionInput = InputOf<
  typeof declared.AddResearchConnectionInput
>;

export type RemoveResearchConnectionInput = InputOf<
  typeof declared.RemoveResearchConnectionInput
>;

export type UpdateClaimContentInput = InputOf<
  typeof declared.UpdateClaimContentInput
>;

export const ResearchClaimDocumentHeaderSchema =
  BaseDocumentHeaderSchema.extend({
    documentType: z.literal(researchClaimDocumentType),
  });

export const ResearchClaimPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.ResearchClaimState.validator,
});

export const ResearchClaimDocumentSchema = z.object({
  header: ResearchClaimDocumentHeaderSchema,
  state: ResearchClaimPHStateSchema,
  initialState: ResearchClaimPHStateSchema,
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

export function AddResearchConnectionInputSchema(): z.ZodObject<
  Properties<AddResearchConnectionInput>
> {
  return declared.AddResearchConnectionInput
    .validator as unknown as z.ZodObject<
    Properties<AddResearchConnectionInput>
  >;
}

export function CreateClaimInputSchema(): z.ZodObject<
  Properties<CreateClaimInput>
> {
  return declared.CreateClaimInput.validator as unknown as z.ZodObject<
    Properties<CreateClaimInput>
  >;
}

export function RemoveResearchConnectionInputSchema(): z.ZodObject<
  Properties<RemoveResearchConnectionInput>
> {
  return declared.RemoveResearchConnectionInput
    .validator as unknown as z.ZodObject<
    Properties<RemoveResearchConnectionInput>
  >;
}

export function ResearchClaimStateSchema(): z.ZodObject<
  Properties<ResearchClaimState>
> {
  return declared.ResearchClaimState.validator as unknown as z.ZodObject<
    Properties<ResearchClaimState>
  >;
}

export function ResearchConnectionSchema(): z.ZodObject<
  Properties<ResearchConnection>
> {
  return declared.ResearchConnection.validator as unknown as z.ZodObject<
    Properties<ResearchConnection>
  >;
}

export function UpdateClaimContentInputSchema(): z.ZodObject<
  Properties<UpdateClaimContentInput>
> {
  return declared.UpdateClaimContentInput.validator as unknown as z.ZodObject<
    Properties<UpdateClaimContentInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
