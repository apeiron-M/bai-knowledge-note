/**
 * Version 2 of the Source document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use SourceV2 and
 * DocumentOf<typeof SourceV2> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const sourceDocumentType = "bai/source";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type SourceType = Mutable<SourceOf<typeof declared.SourceType>>;

export type SourceStatus = Mutable<SourceOf<typeof declared.SourceStatus>>;

export type SourceProvenance = Mutable<
  SourceOf<typeof declared.SourceProvenance>
>;

export type ExtractionStats = Mutable<
  SourceOf<typeof declared.ExtractionStats>
>;

export type SourceAttachment = Mutable<
  SourceOf<typeof declared.SourceAttachment>
>;

export type SourceState = Mutable<SourceOf<typeof declared.SourceState>>;

export type IngestSourceInput = InputOf<typeof declared.IngestSourceInput>;

export type SetSourceStatusInput = InputOf<
  typeof declared.SetSourceStatusInput
>;

export type AddExtractedClaimInput = InputOf<
  typeof declared.AddExtractedClaimInput
>;

export type RecordExtractionStatsInput = InputOf<
  typeof declared.RecordExtractionStatsInput
>;

export type RemoveExtractedClaimInput = InputOf<
  typeof declared.RemoveExtractedClaimInput
>;

export type AttachOriginalFileInput = InputOf<
  typeof declared.AttachOriginalFileInput
>;

export type AddAttachmentInput = InputOf<typeof declared.AddAttachmentInput>;

export type RemoveAttachmentInput = InputOf<
  typeof declared.RemoveAttachmentInput
>;

export const SourceDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(sourceDocumentType),
});

export const SourcePHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.SourceState.validator,
});

export const SourceDocumentSchema = z.object({
  header: SourceDocumentHeaderSchema,
  state: SourcePHStateSchema,
  initialState: SourcePHStateSchema,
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

export function AddAttachmentInputSchema(): z.ZodObject<
  Properties<AddAttachmentInput>
> {
  return declared.AddAttachmentInput.validator as unknown as z.ZodObject<
    Properties<AddAttachmentInput>
  >;
}

export function AddExtractedClaimInputSchema(): z.ZodObject<
  Properties<AddExtractedClaimInput>
> {
  return declared.AddExtractedClaimInput.validator as unknown as z.ZodObject<
    Properties<AddExtractedClaimInput>
  >;
}

export function AttachOriginalFileInputSchema(): z.ZodObject<
  Properties<AttachOriginalFileInput>
> {
  return declared.AttachOriginalFileInput.validator as unknown as z.ZodObject<
    Properties<AttachOriginalFileInput>
  >;
}

export function ExtractionStatsSchema(): z.ZodObject<
  Properties<ExtractionStats>
> {
  return declared.ExtractionStats.validator as unknown as z.ZodObject<
    Properties<ExtractionStats>
  >;
}

export function IngestSourceInputSchema(): z.ZodObject<
  Properties<IngestSourceInput>
> {
  return declared.IngestSourceInput.validator as unknown as z.ZodObject<
    Properties<IngestSourceInput>
  >;
}

export function RecordExtractionStatsInputSchema(): z.ZodObject<
  Properties<RecordExtractionStatsInput>
> {
  return declared.RecordExtractionStatsInput
    .validator as unknown as z.ZodObject<
    Properties<RecordExtractionStatsInput>
  >;
}

export function RemoveAttachmentInputSchema(): z.ZodObject<
  Properties<RemoveAttachmentInput>
> {
  return declared.RemoveAttachmentInput.validator as unknown as z.ZodObject<
    Properties<RemoveAttachmentInput>
  >;
}

export function RemoveExtractedClaimInputSchema(): z.ZodObject<
  Properties<RemoveExtractedClaimInput>
> {
  return declared.RemoveExtractedClaimInput.validator as unknown as z.ZodObject<
    Properties<RemoveExtractedClaimInput>
  >;
}

export function SetSourceStatusInputSchema(): z.ZodObject<
  Properties<SetSourceStatusInput>
> {
  return declared.SetSourceStatusInput.validator as unknown as z.ZodObject<
    Properties<SetSourceStatusInput>
  >;
}

export function SourceAttachmentSchema(): z.ZodObject<
  Properties<SourceAttachment>
> {
  return declared.SourceAttachment.validator as unknown as z.ZodObject<
    Properties<SourceAttachment>
  >;
}

export function SourceProvenanceSchema(): z.ZodObject<
  Properties<SourceProvenance>
> {
  return declared.SourceProvenance.validator as unknown as z.ZodObject<
    Properties<SourceProvenance>
  >;
}

export function SourceStateSchema(): z.ZodObject<Properties<SourceState>> {
  return declared.SourceState.validator as unknown as z.ZodObject<
    Properties<SourceState>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const SourceStatusSchema = declared.SourceStatus
  .validator as unknown as z.ZodEnum<{ [K in SourceStatus]: K }>;

export const SourceTypeSchema = declared.SourceType
  .validator as unknown as z.ZodEnum<{ [K in SourceType]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
