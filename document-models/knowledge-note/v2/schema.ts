/**
 * Version 2 of the KnowledgeNote document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use KnowledgeNoteV2 and
 * DocumentOf<typeof KnowledgeNoteV2> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const knowledgeNoteDocumentType = "bai/knowledge-note";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type NoteStatus = Mutable<SourceOf<typeof declared.NoteStatus>>;

export type SourceOrigin = Mutable<SourceOf<typeof declared.SourceOrigin>>;

export type LinkType = Mutable<SourceOf<typeof declared.LinkType>>;

export type NoteType = Mutable<SourceOf<typeof declared.NoteType>>;

export type KnowledgeNoteState = Mutable<
  SourceOf<typeof declared.KnowledgeNoteState>
>;

export type Provenance = Mutable<SourceOf<typeof declared.Provenance>>;

export type NoteLink = Mutable<SourceOf<typeof declared.NoteLink>>;

export type Topic = Mutable<SourceOf<typeof declared.Topic>>;

export type LifecycleEvent = Mutable<SourceOf<typeof declared.LifecycleEvent>>;

export type KnowledgeNoteLocalState = Mutable<
  SourceOf<typeof declared.KnowledgeNoteLocalState>
>;

export type PersonalTag = Mutable<SourceOf<typeof declared.PersonalTag>>;

export type SetTitleInput = InputOf<typeof declared.SetTitleInput>;

export type SetDescriptionInput = InputOf<typeof declared.SetDescriptionInput>;

export type SetNoteTypeInput = InputOf<typeof declared.SetNoteTypeInput>;

export type SetContentInput = InputOf<typeof declared.SetContentInput>;

export type PatchContentInput = InputOf<typeof declared.PatchContentInput>;

export type SetMetadataFieldInput = InputOf<
  typeof declared.SetMetadataFieldInput
>;

export type SetMetadataListFieldInput = InputOf<
  typeof declared.SetMetadataListFieldInput
>;

export type SetProvenanceInput = InputOf<typeof declared.SetProvenanceInput>;

export type AddLinkInput = InputOf<typeof declared.AddLinkInput>;

export type RemoveLinkInput = InputOf<typeof declared.RemoveLinkInput>;

export type UpdateLinkTypeInput = InputOf<typeof declared.UpdateLinkTypeInput>;

export type AddTopicInput = InputOf<typeof declared.AddTopicInput>;

export type RemoveTopicInput = InputOf<typeof declared.RemoveTopicInput>;

export type SubmitForReviewInput = InputOf<
  typeof declared.SubmitForReviewInput
>;

export type ApproveNoteInput = InputOf<typeof declared.ApproveNoteInput>;

export type RejectNoteInput = InputOf<typeof declared.RejectNoteInput>;

export type ArchiveNoteInput = InputOf<typeof declared.ArchiveNoteInput>;

export type RestoreNoteInput = InputOf<typeof declared.RestoreNoteInput>;

export type SetLastViewedInput = InputOf<typeof declared.SetLastViewedInput>;

export const KnowledgeNoteDocumentHeaderSchema =
  BaseDocumentHeaderSchema.extend({
    documentType: z.literal(knowledgeNoteDocumentType),
  });

export const KnowledgeNotePHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.KnowledgeNoteState.validator,
});

export const KnowledgeNoteDocumentSchema = z.object({
  header: KnowledgeNoteDocumentHeaderSchema,
  state: KnowledgeNotePHStateSchema,
  initialState: KnowledgeNotePHStateSchema,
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

export function AddLinkInputSchema(): z.ZodObject<Properties<AddLinkInput>> {
  return declared.AddLinkInput.validator as unknown as z.ZodObject<
    Properties<AddLinkInput>
  >;
}

export function AddTopicInputSchema(): z.ZodObject<Properties<AddTopicInput>> {
  return declared.AddTopicInput.validator as unknown as z.ZodObject<
    Properties<AddTopicInput>
  >;
}

export function ApproveNoteInputSchema(): z.ZodObject<
  Properties<ApproveNoteInput>
> {
  return declared.ApproveNoteInput.validator as unknown as z.ZodObject<
    Properties<ApproveNoteInput>
  >;
}

export function ArchiveNoteInputSchema(): z.ZodObject<
  Properties<ArchiveNoteInput>
> {
  return declared.ArchiveNoteInput.validator as unknown as z.ZodObject<
    Properties<ArchiveNoteInput>
  >;
}

export function KnowledgeNoteLocalStateSchema(): z.ZodObject<
  Properties<KnowledgeNoteLocalState>
> {
  return declared.KnowledgeNoteLocalState.validator as unknown as z.ZodObject<
    Properties<KnowledgeNoteLocalState>
  >;
}

export function KnowledgeNoteStateSchema(): z.ZodObject<
  Properties<KnowledgeNoteState>
> {
  return declared.KnowledgeNoteState.validator as unknown as z.ZodObject<
    Properties<KnowledgeNoteState>
  >;
}

export function LifecycleEventSchema(): z.ZodObject<
  Properties<LifecycleEvent>
> {
  return declared.LifecycleEvent.validator as unknown as z.ZodObject<
    Properties<LifecycleEvent>
  >;
}

export function NoteLinkSchema(): z.ZodObject<Properties<NoteLink>> {
  return declared.NoteLink.validator as unknown as z.ZodObject<
    Properties<NoteLink>
  >;
}

export function PatchContentInputSchema(): z.ZodObject<
  Properties<PatchContentInput>
> {
  return declared.PatchContentInput.validator as unknown as z.ZodObject<
    Properties<PatchContentInput>
  >;
}

export function PersonalTagSchema(): z.ZodObject<Properties<PersonalTag>> {
  return declared.PersonalTag.validator as unknown as z.ZodObject<
    Properties<PersonalTag>
  >;
}

export function ProvenanceSchema(): z.ZodObject<Properties<Provenance>> {
  return declared.Provenance.validator as unknown as z.ZodObject<
    Properties<Provenance>
  >;
}

export function RejectNoteInputSchema(): z.ZodObject<
  Properties<RejectNoteInput>
> {
  return declared.RejectNoteInput.validator as unknown as z.ZodObject<
    Properties<RejectNoteInput>
  >;
}

export function RemoveLinkInputSchema(): z.ZodObject<
  Properties<RemoveLinkInput>
> {
  return declared.RemoveLinkInput.validator as unknown as z.ZodObject<
    Properties<RemoveLinkInput>
  >;
}

export function RemoveTopicInputSchema(): z.ZodObject<
  Properties<RemoveTopicInput>
> {
  return declared.RemoveTopicInput.validator as unknown as z.ZodObject<
    Properties<RemoveTopicInput>
  >;
}

export function RestoreNoteInputSchema(): z.ZodObject<
  Properties<RestoreNoteInput>
> {
  return declared.RestoreNoteInput.validator as unknown as z.ZodObject<
    Properties<RestoreNoteInput>
  >;
}

export function SetContentInputSchema(): z.ZodObject<
  Properties<SetContentInput>
> {
  return declared.SetContentInput.validator as unknown as z.ZodObject<
    Properties<SetContentInput>
  >;
}

export function SetDescriptionInputSchema(): z.ZodObject<
  Properties<SetDescriptionInput>
> {
  return declared.SetDescriptionInput.validator as unknown as z.ZodObject<
    Properties<SetDescriptionInput>
  >;
}

export function SetLastViewedInputSchema(): z.ZodObject<
  Properties<SetLastViewedInput>
> {
  return declared.SetLastViewedInput.validator as unknown as z.ZodObject<
    Properties<SetLastViewedInput>
  >;
}

export function SetMetadataFieldInputSchema(): z.ZodObject<
  Properties<SetMetadataFieldInput>
> {
  return declared.SetMetadataFieldInput.validator as unknown as z.ZodObject<
    Properties<SetMetadataFieldInput>
  >;
}

export function SetMetadataListFieldInputSchema(): z.ZodObject<
  Properties<SetMetadataListFieldInput>
> {
  return declared.SetMetadataListFieldInput.validator as unknown as z.ZodObject<
    Properties<SetMetadataListFieldInput>
  >;
}

export function SetNoteTypeInputSchema(): z.ZodObject<
  Properties<SetNoteTypeInput>
> {
  return declared.SetNoteTypeInput.validator as unknown as z.ZodObject<
    Properties<SetNoteTypeInput>
  >;
}

export function SetProvenanceInputSchema(): z.ZodObject<
  Properties<SetProvenanceInput>
> {
  return declared.SetProvenanceInput.validator as unknown as z.ZodObject<
    Properties<SetProvenanceInput>
  >;
}

export function SetTitleInputSchema(): z.ZodObject<Properties<SetTitleInput>> {
  return declared.SetTitleInput.validator as unknown as z.ZodObject<
    Properties<SetTitleInput>
  >;
}

export function SubmitForReviewInputSchema(): z.ZodObject<
  Properties<SubmitForReviewInput>
> {
  return declared.SubmitForReviewInput.validator as unknown as z.ZodObject<
    Properties<SubmitForReviewInput>
  >;
}

export function TopicSchema(): z.ZodObject<Properties<Topic>> {
  return declared.Topic.validator as unknown as z.ZodObject<Properties<Topic>>;
}

export function UpdateLinkTypeInputSchema(): z.ZodObject<
  Properties<UpdateLinkTypeInput>
> {
  return declared.UpdateLinkTypeInput.validator as unknown as z.ZodObject<
    Properties<UpdateLinkTypeInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const LinkTypeSchema = declared.LinkType
  .validator as unknown as z.ZodEnum<{ [K in LinkType]: K }>;

export const NoteStatusSchema = declared.NoteStatus
  .validator as unknown as z.ZodEnum<{ [K in NoteStatus]: K }>;

export const NoteTypeSchema = declared.NoteType
  .validator as unknown as z.ZodEnum<{ [K in NoteType]: K }>;

export const SourceOriginSchema = declared.SourceOrigin
  .validator as unknown as z.ZodEnum<{ [K in SourceOrigin]: K }>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
