/**
 * Version 1 of the ScopeOfWork document model, under the names
 * its generated code exported, for the editors, processors and tests that
 * use them. The types and schemas, which read only ./definition.ts.
 * Written by ph migrate. New code can use ScopeOfWorkV1 and
 * DocumentOf<typeof ScopeOfWorkV1> from the model instead.
 */
import {
  BaseDocumentHeaderSchema,
  BaseDocumentStateSchema,
  type InputOf,
  type SourceOf,
} from "document-model";
import { z } from "zod";
import * as declared from "./definition.js";

export const scopeOfWorkDocumentType = "powerhouse/scopeofwork";

type Mutable<T> = T extends readonly (infer TItem)[]
  ? Mutable<TItem>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

export type ScopeOfWorkState = Mutable<
  SourceOf<typeof declared.ScopeOfWorkState>
>;

export type ScopeOfWorkStatus = Mutable<
  SourceOf<typeof declared.ScopeOfWorkStatus>
>;

export type Agent = Mutable<SourceOf<typeof declared.Agent>>;

export type Deliverable = Mutable<SourceOf<typeof declared.Deliverable>>;

export type BudgetAnchorProject = Mutable<
  SourceOf<typeof declared.BudgetAnchorProject>
>;

export type Unit = Mutable<SourceOf<typeof declared.Unit>>;

export type DeliverableStatus = Mutable<
  SourceOf<typeof declared.DeliverableStatus>
>;

export type Progress = Mutable<SourceOf<typeof declared.Progress>>;

export type KeyResult = Mutable<SourceOf<typeof declared.KeyResult>>;

export type Project = Mutable<SourceOf<typeof declared.Project>>;

export type PmCurrency = Mutable<SourceOf<typeof declared.PMCurrency>>;

export type BudgetType = Mutable<SourceOf<typeof declared.BudgetType>>;

export type BudgetExpenditure = Mutable<
  SourceOf<typeof declared.BudgetExpenditure>
>;

export type Roadmap = Mutable<SourceOf<typeof declared.Roadmap>>;

export type Milestone = Mutable<SourceOf<typeof declared.Milestone>>;

export type DeliverablesSet = Mutable<
  SourceOf<typeof declared.DeliverablesSet>
>;

export type DeliverablesCompleted = Mutable<
  SourceOf<typeof declared.DeliverablesCompleted>
>;

export type DeliverableSetStatus = Mutable<
  SourceOf<typeof declared.DeliverableSetStatus>
>;

export type EditScopeOfWorkInput = InputOf<
  typeof declared.EditScopeOfWorkInput
>;

export type ScopeOfWorkStatusInput = Mutable<
  SourceOf<typeof declared.ScopeOfWorkStatusInput>
>;

export type AddDeliverableInput = InputOf<typeof declared.AddDeliverableInput>;

export type PmDeliverableStatusInput = Mutable<
  SourceOf<typeof declared.PMDeliverableStatusInput>
>;

export type RemoveDeliverableInput = InputOf<
  typeof declared.RemoveDeliverableInput
>;

export type EditDeliverableInput = InputOf<
  typeof declared.EditDeliverableInput
>;

export type SetDeliverableProgressInput = InputOf<
  typeof declared.SetDeliverableProgressInput
>;

export type ProgressInput = InputOf<typeof declared.ProgressInput>;

export type StoryPointInput = InputOf<typeof declared.StoryPointInput>;

export type AddKeyResultInput = InputOf<typeof declared.AddKeyResultInput>;

export type RemoveKeyResultInput = InputOf<
  typeof declared.RemoveKeyResultInput
>;

export type EditKeyResultInput = InputOf<typeof declared.EditKeyResultInput>;

export type SetDeliverableBudgetAnchorProjectInput = InputOf<
  typeof declared.SetDeliverableBudgetAnchorProjectInput
>;

export type LinkDeliverableGoalInput = InputOf<
  typeof declared.LinkDeliverableGoalInput
>;

export type AddRoadmapInput = InputOf<typeof declared.AddRoadmapInput>;

export type RemoveRoadmapInput = InputOf<typeof declared.RemoveRoadmapInput>;

export type EditRoadmapInput = InputOf<typeof declared.EditRoadmapInput>;

export type AddMilestoneInput = InputOf<typeof declared.AddMilestoneInput>;

export type RemoveMilestoneInput = InputOf<
  typeof declared.RemoveMilestoneInput
>;

export type EditMilestoneInput = InputOf<typeof declared.EditMilestoneInput>;

export type AddCoordinatorInput = InputOf<typeof declared.AddCoordinatorInput>;

export type RemoveCoordinatorInput = InputOf<
  typeof declared.RemoveCoordinatorInput
>;

export type AddMilestoneDeliverableInput = InputOf<
  typeof declared.AddMilestoneDeliverableInput
>;

export type RemoveMilestoneDeliverableInput = InputOf<
  typeof declared.RemoveMilestoneDeliverableInput
>;

export type EditDeliverablesSetInput = InputOf<
  typeof declared.EditDeliverablesSetInput
>;

export type DeliverableSetStatusInput = Mutable<
  SourceOf<typeof declared.DeliverableSetStatusInput>
>;

export type DeliverablesCompletedInput = InputOf<
  typeof declared.DeliverablesCompletedInput
>;

export type AddDeliverableInSetInput = InputOf<
  typeof declared.AddDeliverableInSetInput
>;

export type RemoveDeliverableInSetInput = InputOf<
  typeof declared.RemoveDeliverableInSetInput
>;

export type AddAgentInput = InputOf<typeof declared.AddAgentInput>;

export type RemoveAgentInput = InputOf<typeof declared.RemoveAgentInput>;

export type EditAgentInput = InputOf<typeof declared.EditAgentInput>;

export type AddProjectInput = InputOf<typeof declared.AddProjectInput>;

export type PmBudgetTypeInput = Mutable<
  SourceOf<typeof declared.PMBudgetTypeInput>
>;

export type PmCurrencyInput = Mutable<
  SourceOf<typeof declared.PMCurrencyInput>
>;

export type UpdateProjectInput = InputOf<typeof declared.UpdateProjectInput>;

export type UpdateProjectOwnerInput = InputOf<
  typeof declared.UpdateProjectOwnerInput
>;

export type RemoveProjectInput = InputOf<typeof declared.RemoveProjectInput>;

export type SetProjectMarginInput = InputOf<
  typeof declared.SetProjectMarginInput
>;

export type SetProjectTotalBudgetInput = InputOf<
  typeof declared.SetProjectTotalBudgetInput
>;

export type AddProjectDeliverableInput = InputOf<
  typeof declared.AddProjectDeliverableInput
>;

export type RemoveProjectDeliverableInput = InputOf<
  typeof declared.RemoveProjectDeliverableInput
>;

export type SetProjectExpenditureInput = InputOf<
  typeof declared.SetProjectExpenditureInput
>;

export type LinkProjectWbsInput = InputOf<typeof declared.LinkProjectWbsInput>;

export type AddProjectKnowledgeRefInput = InputOf<
  typeof declared.AddProjectKnowledgeRefInput
>;

export type RemoveProjectKnowledgeRefInput = InputOf<
  typeof declared.RemoveProjectKnowledgeRefInput
>;

export type SetProjectReferencesInput = InputOf<
  typeof declared.SetProjectReferencesInput
>;

export const ScopeOfWorkDocumentHeaderSchema = BaseDocumentHeaderSchema.extend({
  documentType: z.literal(scopeOfWorkDocumentType),
});

export const ScopeOfWorkPHStateSchema = BaseDocumentStateSchema.extend({
  global: declared.ScopeOfWorkState.validator,
});

export const ScopeOfWorkDocumentSchema = z.object({
  header: ScopeOfWorkDocumentHeaderSchema,
  state: ScopeOfWorkPHStateSchema,
  initialState: ScopeOfWorkPHStateSchema,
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

export function AddAgentInputSchema(): z.ZodObject<Properties<AddAgentInput>> {
  return declared.AddAgentInput.validator as unknown as z.ZodObject<
    Properties<AddAgentInput>
  >;
}

export function AddCoordinatorInputSchema(): z.ZodObject<
  Properties<AddCoordinatorInput>
> {
  return declared.AddCoordinatorInput.validator as unknown as z.ZodObject<
    Properties<AddCoordinatorInput>
  >;
}

export function AddDeliverableInSetInputSchema(): z.ZodObject<
  Properties<AddDeliverableInSetInput>
> {
  return declared.AddDeliverableInSetInput.validator as unknown as z.ZodObject<
    Properties<AddDeliverableInSetInput>
  >;
}

export function AddDeliverableInputSchema(): z.ZodObject<
  Properties<AddDeliverableInput>
> {
  return declared.AddDeliverableInput.validator as unknown as z.ZodObject<
    Properties<AddDeliverableInput>
  >;
}

export function AddKeyResultInputSchema(): z.ZodObject<
  Properties<AddKeyResultInput>
> {
  return declared.AddKeyResultInput.validator as unknown as z.ZodObject<
    Properties<AddKeyResultInput>
  >;
}

export function AddMilestoneDeliverableInputSchema(): z.ZodObject<
  Properties<AddMilestoneDeliverableInput>
> {
  return declared.AddMilestoneDeliverableInput
    .validator as unknown as z.ZodObject<
    Properties<AddMilestoneDeliverableInput>
  >;
}

export function AddMilestoneInputSchema(): z.ZodObject<
  Properties<AddMilestoneInput>
> {
  return declared.AddMilestoneInput.validator as unknown as z.ZodObject<
    Properties<AddMilestoneInput>
  >;
}

export function AddProjectDeliverableInputSchema(): z.ZodObject<
  Properties<AddProjectDeliverableInput>
> {
  return declared.AddProjectDeliverableInput
    .validator as unknown as z.ZodObject<
    Properties<AddProjectDeliverableInput>
  >;
}

export function AddProjectInputSchema(): z.ZodObject<
  Properties<AddProjectInput>
> {
  return declared.AddProjectInput.validator as unknown as z.ZodObject<
    Properties<AddProjectInput>
  >;
}

export function AddProjectKnowledgeRefInputSchema(): z.ZodObject<
  Properties<AddProjectKnowledgeRefInput>
> {
  return declared.AddProjectKnowledgeRefInput
    .validator as unknown as z.ZodObject<
    Properties<AddProjectKnowledgeRefInput>
  >;
}

export function AddRoadmapInputSchema(): z.ZodObject<
  Properties<AddRoadmapInput>
> {
  return declared.AddRoadmapInput.validator as unknown as z.ZodObject<
    Properties<AddRoadmapInput>
  >;
}

export function AgentSchema(): z.ZodObject<Properties<Agent>> {
  return declared.Agent.validator as unknown as z.ZodObject<Properties<Agent>>;
}

export function BudgetAnchorProjectSchema(): z.ZodObject<
  Properties<BudgetAnchorProject>
> {
  return declared.BudgetAnchorProject.validator as unknown as z.ZodObject<
    Properties<BudgetAnchorProject>
  >;
}

export function BudgetExpenditureSchema(): z.ZodObject<
  Properties<BudgetExpenditure>
> {
  return declared.BudgetExpenditure.validator as unknown as z.ZodObject<
    Properties<BudgetExpenditure>
  >;
}

export function DeliverableSchema(): z.ZodObject<Properties<Deliverable>> {
  return declared.Deliverable.validator as unknown as z.ZodObject<
    Properties<Deliverable>
  >;
}

export function DeliverablesCompletedSchema(): z.ZodObject<
  Properties<DeliverablesCompleted>
> {
  return declared.DeliverablesCompleted.validator as unknown as z.ZodObject<
    Properties<DeliverablesCompleted>
  >;
}

export function DeliverablesCompletedInputSchema(): z.ZodObject<
  Properties<DeliverablesCompletedInput>
> {
  return declared.DeliverablesCompletedInput
    .validator as unknown as z.ZodObject<
    Properties<DeliverablesCompletedInput>
  >;
}

export function DeliverablesSetSchema(): z.ZodObject<
  Properties<DeliverablesSet>
> {
  return declared.DeliverablesSet.validator as unknown as z.ZodObject<
    Properties<DeliverablesSet>
  >;
}

export function EditAgentInputSchema(): z.ZodObject<
  Properties<EditAgentInput>
> {
  return declared.EditAgentInput.validator as unknown as z.ZodObject<
    Properties<EditAgentInput>
  >;
}

export function EditDeliverableInputSchema(): z.ZodObject<
  Properties<EditDeliverableInput>
> {
  return declared.EditDeliverableInput.validator as unknown as z.ZodObject<
    Properties<EditDeliverableInput>
  >;
}

export function EditDeliverablesSetInputSchema(): z.ZodObject<
  Properties<EditDeliverablesSetInput>
> {
  return declared.EditDeliverablesSetInput.validator as unknown as z.ZodObject<
    Properties<EditDeliverablesSetInput>
  >;
}

export function EditKeyResultInputSchema(): z.ZodObject<
  Properties<EditKeyResultInput>
> {
  return declared.EditKeyResultInput.validator as unknown as z.ZodObject<
    Properties<EditKeyResultInput>
  >;
}

export function EditMilestoneInputSchema(): z.ZodObject<
  Properties<EditMilestoneInput>
> {
  return declared.EditMilestoneInput.validator as unknown as z.ZodObject<
    Properties<EditMilestoneInput>
  >;
}

export function EditRoadmapInputSchema(): z.ZodObject<
  Properties<EditRoadmapInput>
> {
  return declared.EditRoadmapInput.validator as unknown as z.ZodObject<
    Properties<EditRoadmapInput>
  >;
}

export function EditScopeOfWorkInputSchema(): z.ZodObject<
  Properties<EditScopeOfWorkInput>
> {
  return declared.EditScopeOfWorkInput.validator as unknown as z.ZodObject<
    Properties<EditScopeOfWorkInput>
  >;
}

export function KeyResultSchema(): z.ZodObject<Properties<KeyResult>> {
  return declared.KeyResult.validator as unknown as z.ZodObject<
    Properties<KeyResult>
  >;
}

export function LinkDeliverableGoalInputSchema(): z.ZodObject<
  Properties<LinkDeliverableGoalInput>
> {
  return declared.LinkDeliverableGoalInput.validator as unknown as z.ZodObject<
    Properties<LinkDeliverableGoalInput>
  >;
}

export function LinkProjectWbsInputSchema(): z.ZodObject<
  Properties<LinkProjectWbsInput>
> {
  return declared.LinkProjectWbsInput.validator as unknown as z.ZodObject<
    Properties<LinkProjectWbsInput>
  >;
}

export function MilestoneSchema(): z.ZodObject<Properties<Milestone>> {
  return declared.Milestone.validator as unknown as z.ZodObject<
    Properties<Milestone>
  >;
}

export function ProgressSchema(): z.ZodObject<Properties<Progress>> {
  return declared.Progress.validator as unknown as z.ZodObject<
    Properties<Progress>
  >;
}

export function ProgressInputSchema(): z.ZodObject<Properties<ProgressInput>> {
  return declared.ProgressInput.validator as unknown as z.ZodObject<
    Properties<ProgressInput>
  >;
}

export function ProjectSchema(): z.ZodObject<Properties<Project>> {
  return declared.Project.validator as unknown as z.ZodObject<
    Properties<Project>
  >;
}

export function RemoveAgentInputSchema(): z.ZodObject<
  Properties<RemoveAgentInput>
> {
  return declared.RemoveAgentInput.validator as unknown as z.ZodObject<
    Properties<RemoveAgentInput>
  >;
}

export function RemoveCoordinatorInputSchema(): z.ZodObject<
  Properties<RemoveCoordinatorInput>
> {
  return declared.RemoveCoordinatorInput.validator as unknown as z.ZodObject<
    Properties<RemoveCoordinatorInput>
  >;
}

export function RemoveDeliverableInSetInputSchema(): z.ZodObject<
  Properties<RemoveDeliverableInSetInput>
> {
  return declared.RemoveDeliverableInSetInput
    .validator as unknown as z.ZodObject<
    Properties<RemoveDeliverableInSetInput>
  >;
}

export function RemoveDeliverableInputSchema(): z.ZodObject<
  Properties<RemoveDeliverableInput>
> {
  return declared.RemoveDeliverableInput.validator as unknown as z.ZodObject<
    Properties<RemoveDeliverableInput>
  >;
}

export function RemoveKeyResultInputSchema(): z.ZodObject<
  Properties<RemoveKeyResultInput>
> {
  return declared.RemoveKeyResultInput.validator as unknown as z.ZodObject<
    Properties<RemoveKeyResultInput>
  >;
}

export function RemoveMilestoneDeliverableInputSchema(): z.ZodObject<
  Properties<RemoveMilestoneDeliverableInput>
> {
  return declared.RemoveMilestoneDeliverableInput
    .validator as unknown as z.ZodObject<
    Properties<RemoveMilestoneDeliverableInput>
  >;
}

export function RemoveMilestoneInputSchema(): z.ZodObject<
  Properties<RemoveMilestoneInput>
> {
  return declared.RemoveMilestoneInput.validator as unknown as z.ZodObject<
    Properties<RemoveMilestoneInput>
  >;
}

export function RemoveProjectDeliverableInputSchema(): z.ZodObject<
  Properties<RemoveProjectDeliverableInput>
> {
  return declared.RemoveProjectDeliverableInput
    .validator as unknown as z.ZodObject<
    Properties<RemoveProjectDeliverableInput>
  >;
}

export function RemoveProjectInputSchema(): z.ZodObject<
  Properties<RemoveProjectInput>
> {
  return declared.RemoveProjectInput.validator as unknown as z.ZodObject<
    Properties<RemoveProjectInput>
  >;
}

export function RemoveProjectKnowledgeRefInputSchema(): z.ZodObject<
  Properties<RemoveProjectKnowledgeRefInput>
> {
  return declared.RemoveProjectKnowledgeRefInput
    .validator as unknown as z.ZodObject<
    Properties<RemoveProjectKnowledgeRefInput>
  >;
}

export function RemoveRoadmapInputSchema(): z.ZodObject<
  Properties<RemoveRoadmapInput>
> {
  return declared.RemoveRoadmapInput.validator as unknown as z.ZodObject<
    Properties<RemoveRoadmapInput>
  >;
}

export function RoadmapSchema(): z.ZodObject<Properties<Roadmap>> {
  return declared.Roadmap.validator as unknown as z.ZodObject<
    Properties<Roadmap>
  >;
}

export function ScopeOfWorkStateSchema(): z.ZodObject<
  Properties<ScopeOfWorkState>
> {
  return declared.ScopeOfWorkState.validator as unknown as z.ZodObject<
    Properties<ScopeOfWorkState>
  >;
}

export function SetDeliverableBudgetAnchorProjectInputSchema(): z.ZodObject<
  Properties<SetDeliverableBudgetAnchorProjectInput>
> {
  return declared.SetDeliverableBudgetAnchorProjectInput
    .validator as unknown as z.ZodObject<
    Properties<SetDeliverableBudgetAnchorProjectInput>
  >;
}

export function SetDeliverableProgressInputSchema(): z.ZodObject<
  Properties<SetDeliverableProgressInput>
> {
  return declared.SetDeliverableProgressInput
    .validator as unknown as z.ZodObject<
    Properties<SetDeliverableProgressInput>
  >;
}

export function SetProjectExpenditureInputSchema(): z.ZodObject<
  Properties<SetProjectExpenditureInput>
> {
  return declared.SetProjectExpenditureInput
    .validator as unknown as z.ZodObject<
    Properties<SetProjectExpenditureInput>
  >;
}

export function SetProjectMarginInputSchema(): z.ZodObject<
  Properties<SetProjectMarginInput>
> {
  return declared.SetProjectMarginInput.validator as unknown as z.ZodObject<
    Properties<SetProjectMarginInput>
  >;
}

export function SetProjectReferencesInputSchema(): z.ZodObject<
  Properties<SetProjectReferencesInput>
> {
  return declared.SetProjectReferencesInput.validator as unknown as z.ZodObject<
    Properties<SetProjectReferencesInput>
  >;
}

export function SetProjectTotalBudgetInputSchema(): z.ZodObject<
  Properties<SetProjectTotalBudgetInput>
> {
  return declared.SetProjectTotalBudgetInput
    .validator as unknown as z.ZodObject<
    Properties<SetProjectTotalBudgetInput>
  >;
}

export function StoryPointInputSchema(): z.ZodObject<
  Properties<StoryPointInput>
> {
  return declared.StoryPointInput.validator as unknown as z.ZodObject<
    Properties<StoryPointInput>
  >;
}

export function UpdateProjectInputSchema(): z.ZodObject<
  Properties<UpdateProjectInput>
> {
  return declared.UpdateProjectInput.validator as unknown as z.ZodObject<
    Properties<UpdateProjectInput>
  >;
}

export function UpdateProjectOwnerInputSchema(): z.ZodObject<
  Properties<UpdateProjectOwnerInput>
> {
  return declared.UpdateProjectOwnerInput.validator as unknown as z.ZodObject<
    Properties<UpdateProjectOwnerInput>
  >;
}

export type definedNonNullAny = {};

export const isDefinedNonNullAny = (v: any): v is definedNonNullAny =>
  v !== undefined && v !== null;

export const definedNonNullAnySchema = z
  .any()
  .refine((v) => isDefinedNonNullAny(v));

export const BudgetTypeSchema = declared.BudgetType
  .validator as unknown as z.ZodEnum<{ [K in BudgetType]: K }>;

export const DeliverableSetStatusSchema = declared.DeliverableSetStatus
  .validator as unknown as z.ZodEnum<{ [K in DeliverableSetStatus]: K }>;

export const DeliverableSetStatusInputSchema = declared
  .DeliverableSetStatusInput.validator as unknown as z.ZodEnum<{
  [K in DeliverableSetStatusInput]: K;
}>;

export const DeliverableStatusSchema = declared.DeliverableStatus
  .validator as unknown as z.ZodEnum<{ [K in DeliverableStatus]: K }>;

export const PmBudgetTypeInputSchema = declared.PMBudgetTypeInput
  .validator as unknown as z.ZodEnum<{ [K in PmBudgetTypeInput]: K }>;

export const PmCurrencySchema = declared.PMCurrency
  .validator as unknown as z.ZodEnum<{ [K in PmCurrency]: K }>;

export const PmCurrencyInputSchema = declared.PMCurrencyInput
  .validator as unknown as z.ZodEnum<{ [K in PmCurrencyInput]: K }>;

export const PmDeliverableStatusInputSchema = declared.PMDeliverableStatusInput
  .validator as unknown as z.ZodEnum<{ [K in PmDeliverableStatusInput]: K }>;

export const ScopeOfWorkStatusSchema = declared.ScopeOfWorkStatus
  .validator as unknown as z.ZodEnum<{ [K in ScopeOfWorkStatus]: K }>;

export const ScopeOfWorkStatusInputSchema = declared.ScopeOfWorkStatusInput
  .validator as unknown as z.ZodEnum<{ [K in ScopeOfWorkStatusInput]: K }>;

export const UnitSchema = declared.Unit.validator as unknown as z.ZodEnum<{
  [K in Unit]: K;
}>;

type Properties<T> = Required<{ [K in keyof T]: z.ZodType<T[K]> }>;
