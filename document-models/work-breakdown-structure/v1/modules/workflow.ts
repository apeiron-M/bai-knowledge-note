/**
 * The Work Breakdown Structure workflow operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddDependenciesInput,
  AssignGoalInput,
  RemoveDependenciesInput,
  SetGoalStatusInput,
  SetOutcomeInput,
  workBreakdownStructureModel,
} from "../definition.js";

export const workBreakdownStructureWorkflow =
  workBreakdownStructureModel.module("workflow", {
    operations: (scopes) => ({
      setGoalStatus: scopes.global({
        input: SetGoalStatusInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
          MissingBlockReasonError: {
            code: "MISSING_BLOCK_REASON",
            description: "status BLOCKED requires a non-empty blockReason",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { GoalNotFoundError, MissingBlockReasonError } },
        ) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          if (
            action.input.status === "BLOCKED" &&
            !action.input.blockReason?.trim()
          )
            throw new MissingBlockReasonError("BLOCKED requires a blockReason");
          g.status = action.input.status;
          g.blockReason =
            action.input.status === "BLOCKED"
              ? (action.input.blockReason ?? null)
              : null;
          if (action.input.outcome) g.outcome = action.input.outcome;
        },
      }),
      assignGoal: scopes.global({
        input: AssignGoalInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
        },
        reduce(state, _input, { action, errors: { GoalNotFoundError } }) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          g.assignee = action.input.assignee || null;
        },
      }),
      setOutcome: scopes.global({
        input: SetOutcomeInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
        },
        reduce(state, _input, { action, errors: { GoalNotFoundError } }) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          g.outcome = action.input.outcome || null;
        },
      }),
      addDependencies: scopes.global({
        input: AddDependenciesInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
          DependencyNotFoundError: {
            code: "DEPENDENCY_NOT_FOUND",
            description: "A dependency id does not exist in this WBS",
          },
          InvalidDependencyError: {
            code: "INVALID_DEPENDENCY",
            description: "A goal cannot depend on itself",
          },
        },
        reduce(
          state,
          _input,
          {
            action,
            errors: {
              DependencyNotFoundError,
              GoalNotFoundError,
              InvalidDependencyError,
            },
          },
        ) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          for (const dep of action.input.dependencies) {
            if (dep === g.id)
              throw new InvalidDependencyError("Goal cannot depend on itself");
            if (!state.goals.some((o) => o.id === dep))
              throw new DependencyNotFoundError("Dependency goal not found");
          }
          for (const dep of action.input.dependencies)
            if (!g.dependencies.includes(dep)) g.dependencies.push(dep);
        },
      }),
      removeDependencies: scopes.global({
        input: RemoveDependenciesInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
        },
        reduce(state, _input, { action, errors: { GoalNotFoundError } }) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          g.dependencies = g.dependencies.filter(
            (d) => !action.input.dependencies.includes(d),
          );
        },
      }),
    }),
  });
