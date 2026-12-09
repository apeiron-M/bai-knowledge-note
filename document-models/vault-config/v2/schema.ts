/**
 * Version 2 of the VaultConfig document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use VaultConfigV2 and
 * DocumentOf<typeof VaultConfigV2> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const vaultConfigDocumentType = "bai/vault-config";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type Dimension = Mutable<SourceOf<typeof declared.Dimension>>;

export type VocabularyKey = Mutable<SourceOf<typeof declared.VocabularyKey>>;

export type MaintenanceCondition = Mutable<
  SourceOf<typeof declared.MaintenanceCondition>
>;

export type DimensionPosition = Mutable<
  SourceOf<typeof declared.DimensionPosition>
>;

export type DimensionConfig = Mutable<
  SourceOf<typeof declared.DimensionConfig>
>;

export type VocabularyMap = Mutable<SourceOf<typeof declared.VocabularyMap>>;

export type PipelineConfig = Mutable<SourceOf<typeof declared.PipelineConfig>>;

export type PipelineDepth = Mutable<SourceOf<typeof declared.PipelineDepth>>;

export type MaintenanceConfig = Mutable<
  SourceOf<typeof declared.MaintenanceConfig>
>;

export type ExtractionCategory = Mutable<
  SourceOf<typeof declared.ExtractionCategory>
>;

export type NoteSchemaConfig = Mutable<
  SourceOf<typeof declared.NoteSchemaConfig>
>;

export type MocSchemaConfig = Mutable<
  SourceOf<typeof declared.MocSchemaConfig>
>;

export type VaultConfigState = Mutable<
  SourceOf<typeof declared.VaultConfigState>
>;

export type InitializeConfigInput = InputOf<
  typeof declared.InitializeConfigInput
>;

export type UpdateDimensionInput = InputOf<
  typeof declared.UpdateDimensionInput
>;

export type UpdateVocabularyInput = InputOf<
  typeof declared.UpdateVocabularyInput
>;

export type UpdatePipelineConfigInput = InputOf<
  typeof declared.UpdatePipelineConfigInput
>;

export type UpdateMaintenanceThresholdInput = InputOf<
  typeof declared.UpdateMaintenanceThresholdInput
>;

export type AddExtractionCategoryInput = InputOf<
  typeof declared.AddExtractionCategoryInput
>;

export type ToggleExtractionCategoryInput = InputOf<
  typeof declared.ToggleExtractionCategoryInput
>;

export type ToggleFeatureInput = InputOf<typeof declared.ToggleFeatureInput>;

export const VaultConfigDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(vaultConfigDocumentType),
});

export const VaultConfigPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.VaultConfigState.validator,
});

export const VaultConfigDocumentSchema = z.object({
  header: VaultConfigDocumentHeaderSchema,
  state: VaultConfigPHStateSchema,
  initialState: VaultConfigPHStateSchema,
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

export function AddExtractionCategoryInputSchema(): z.ZodObject<
  Properties<AddExtractionCategoryInput>
> {
  return declared.AddExtractionCategoryInput
    .validator as unknown as z.ZodObject<
    Properties<AddExtractionCategoryInput>
  >;
}

export function DimensionConfigSchema(): z.ZodObject<
  Properties<DimensionConfig>
> {
  return declared.DimensionConfig.validator as unknown as z.ZodObject<
    Properties<DimensionConfig>
  >;
}

export function DimensionPositionSchema(): z.ZodObject<
  Properties<DimensionPosition>
> {
  return declared.DimensionPosition.validator as unknown as z.ZodObject<
    Properties<DimensionPosition>
  >;
}

export function ExtractionCategorySchema(): z.ZodObject<
  Properties<ExtractionCategory>
> {
  return declared.ExtractionCategory.validator as unknown as z.ZodObject<
    Properties<ExtractionCategory>
  >;
}

export function InitializeConfigInputSchema(): z.ZodObject<
  Properties<InitializeConfigInput>
> {
  return declared.InitializeConfigInput.validator as unknown as z.ZodObject<
    Properties<InitializeConfigInput>
  >;
}

export function MaintenanceConfigSchema(): z.ZodObject<
  Properties<MaintenanceConfig>
> {
  return declared.MaintenanceConfig.validator as unknown as z.ZodObject<
    Properties<MaintenanceConfig>
  >;
}

export function MocSchemaConfigSchema(): z.ZodObject<
  Properties<MocSchemaConfig>
> {
  return declared.MocSchemaConfig.validator as unknown as z.ZodObject<
    Properties<MocSchemaConfig>
  >;
}

export function NoteSchemaConfigSchema(): z.ZodObject<
  Properties<NoteSchemaConfig>
> {
  return declared.NoteSchemaConfig.validator as unknown as z.ZodObject<
    Properties<NoteSchemaConfig>
  >;
}

export function PipelineConfigSchema(): z.ZodObject<
  Properties<PipelineConfig>
> {
  return declared.PipelineConfig.validator as unknown as z.ZodObject<
    Properties<PipelineConfig>
  >;
}

export function ToggleExtractionCategoryInputSchema(): z.ZodObject<
  Properties<ToggleExtractionCategoryInput>
> {
  return declared.ToggleExtractionCategoryInput
    .validator as unknown as z.ZodObject<
    Properties<ToggleExtractionCategoryInput>
  >;
}

export function ToggleFeatureInputSchema(): z.ZodObject<
  Properties<ToggleFeatureInput>
> {
  return declared.ToggleFeatureInput.validator as unknown as z.ZodObject<
    Properties<ToggleFeatureInput>
  >;
}

export function UpdateDimensionInputSchema(): z.ZodObject<
  Properties<UpdateDimensionInput>
> {
  return declared.UpdateDimensionInput.validator as unknown as z.ZodObject<
    Properties<UpdateDimensionInput>
  >;
}

export function UpdateMaintenanceThresholdInputSchema(): z.ZodObject<
  Properties<UpdateMaintenanceThresholdInput>
> {
  return declared.UpdateMaintenanceThresholdInput
    .validator as unknown as z.ZodObject<
    Properties<UpdateMaintenanceThresholdInput>
  >;
}

export function UpdatePipelineConfigInputSchema(): z.ZodObject<
  Properties<UpdatePipelineConfigInput>
> {
  return declared.UpdatePipelineConfigInput.validator as unknown as z.ZodObject<
    Properties<UpdatePipelineConfigInput>
  >;
}

export function UpdateVocabularyInputSchema(): z.ZodObject<
  Properties<UpdateVocabularyInput>
> {
  return declared.UpdateVocabularyInput.validator as unknown as z.ZodObject<
    Properties<UpdateVocabularyInput>
  >;
}

export function VaultConfigStateSchema(): z.ZodObject<
  Properties<VaultConfigState>
> {
  return declared.VaultConfigState.validator as unknown as z.ZodObject<
    Properties<VaultConfigState>
  >;
}

export function VocabularyMapSchema(): z.ZodObject<Properties<VocabularyMap>> {
  return declared.VocabularyMap.validator as unknown as z.ZodObject<
    Properties<VocabularyMap>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const DimensionSchema = declared.Dimension
  .validator as unknown as z.ZodEnum<{ [K in Dimension]: K }>;

export const MaintenanceConditionSchema = declared.MaintenanceCondition
  .validator as unknown as z.ZodEnum<{ [K in MaintenanceCondition]: K }>;

export const PipelineDepthSchema = declared.PipelineDepth
  .validator as unknown as z.ZodEnum<{ [K in PipelineDepth]: K }>;

export const VocabularyKeySchema = declared.VocabularyKey
  .validator as unknown as z.ZodEnum<{ [K in VocabularyKey]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
