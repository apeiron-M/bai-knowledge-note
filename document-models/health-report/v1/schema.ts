/**
 * Version 1 of the HealthReport document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use HealthReportV1 and
 * DocumentOf<typeof HealthReportV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const healthReportDocumentType = "bai/health-report";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type HealthStatus = Mutable<SourceOf<typeof declared.HealthStatus>>;

export type HealthCategory = Mutable<SourceOf<typeof declared.HealthCategory>>;

export type HealthCheck = Mutable<SourceOf<typeof declared.HealthCheck>>;

export type GraphMetrics = Mutable<SourceOf<typeof declared.GraphMetrics>>;

export type HealthReportState = Mutable<
  SourceOf<typeof declared.HealthReportState>
>;

export type GraphMetricsInput = InputOf<typeof declared.GraphMetricsInput>;

export type GenerateReportInput = InputOf<typeof declared.GenerateReportInput>;

export type AddCheckInput = InputOf<typeof declared.AddCheckInput>;

export const HealthReportDocumentHeaderSchema = BaseDocumentHeaderSchema.extend(
  { documentType: z.literal(healthReportDocumentType) },
);

export const HealthReportPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.HealthReportState.validator,
});

export const HealthReportDocumentSchema = z.object({
  header: HealthReportDocumentHeaderSchema,
  state: HealthReportPHStateSchema,
  initialState: HealthReportPHStateSchema,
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

export function AddCheckInputSchema(): z.ZodObject<Properties<AddCheckInput>> {
  return declared.AddCheckInput.validator as unknown as z.ZodObject<
    Properties<AddCheckInput>
  >;
}

export function GenerateReportInputSchema(): z.ZodObject<
  Properties<GenerateReportInput>
> {
  return declared.GenerateReportInput.validator as unknown as z.ZodObject<
    Properties<GenerateReportInput>
  >;
}

export function GraphMetricsSchema(): z.ZodObject<Properties<GraphMetrics>> {
  return declared.GraphMetrics.validator as unknown as z.ZodObject<
    Properties<GraphMetrics>
  >;
}

export function GraphMetricsInputSchema(): z.ZodObject<
  Properties<GraphMetricsInput>
> {
  return declared.GraphMetricsInput.validator as unknown as z.ZodObject<
    Properties<GraphMetricsInput>
  >;
}

export function HealthCheckSchema(): z.ZodObject<Properties<HealthCheck>> {
  return declared.HealthCheck.validator as unknown as z.ZodObject<
    Properties<HealthCheck>
  >;
}

export function HealthReportStateSchema(): z.ZodObject<
  Properties<HealthReportState>
> {
  return declared.HealthReportState.validator as unknown as z.ZodObject<
    Properties<HealthReportState>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const HealthCategorySchema = declared.HealthCategory
  .validator as unknown as z.ZodEnum<{ [K in HealthCategory]: K }>;

export const HealthStatusSchema = declared.HealthStatus
  .validator as unknown as z.ZodEnum<{ [K in HealthStatus]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
