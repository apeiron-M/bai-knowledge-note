/**
 * The Work Breakdown Structure goals operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  CreateGoalInput,
  DeleteGoalInput,
  ReorderInput,
  UpdateGoalDescriptionInput,
  workBreakdownStructureModel,
} from "../definition.js";
import { collectSubtreeIds, rebuildDepthFirst } from "../tree-utils.js";

export const workBreakdownStructureGoals = workBreakdownStructureModel.module(
  "goals",
  {
    operations: (scopes) => ({
      createGoal: scopes.global({
        input: CreateGoalInput,
        errors: {
          DuplicateGoalIdError: {
            code: "DUPLICATE_GOAL_ID",
            description: "A goal with this id already exists",
          },
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "Referenced goal (parent or insertBefore) not found",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { DuplicateGoalIdError, GoalNotFoundError } },
        ) {
          if (state.goals.some((g) => g.id === action.input.id))
            throw new DuplicateGoalIdError("Goal id already exists");
          const parentId = action.input.parentId || null;
          if (parentId && !state.goals.some((g) => g.id === parentId))
            throw new GoalNotFoundError("Parent goal not found");
          let index = state.goals.length;
          if (action.input.insertBefore) {
            const i = state.goals.findIndex(
              (g) => g.id === action.input.insertBefore,
            );
            if (i === -1)
              throw new GoalNotFoundError("insertBefore goal not found");
            index = i;
          }
          state.goals.splice(index, 0, {
            id: action.input.id,
            description: action.input.description,
            status: "TODO",
            parentId,
            assignee: action.input.assignee || null,
            dependencies: [],
            blockReason: null,
            outcome: null,
            notes: [],
          });
          state.goals = rebuildDepthFirst(state.goals);
        },
      }),
      updateGoalDescription: scopes.global({
        input: UpdateGoalDescriptionInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
        },
        reduce(state, _input, { action, errors: { GoalNotFoundError } }) {
          const g = state.goals.find((g) => g.id === action.input.id);
          if (!g) throw new GoalNotFoundError("Goal not found");
          g.description = action.input.description;
        },
      }),
      deleteGoal: scopes.global({
        input: DeleteGoalInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
        },
        reduce(state, _input, { action, errors: { GoalNotFoundError } }) {
          if (!state.goals.some((g) => g.id === action.input.id))
            throw new GoalNotFoundError("Goal not found");
          const removed = collectSubtreeIds(state.goals, action.input.id);
          state.goals = state.goals.filter((g) => !removed.has(g.id));
          for (const g of state.goals)
            g.dependencies = g.dependencies.filter((d) => !removed.has(d));
        },
      }),
      reorder: scopes.global({
        input: ReorderInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description:
              "No goal with this id (or insertBefore target missing)",
          },
          InvalidParentError: {
            code: "INVALID_PARENT",
            description:
              "parentId is the goal itself or one of its descendants",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { GoalNotFoundError, InvalidParentError } },
        ) {
          const goal = state.goals.find((g) => g.id === action.input.id);
          if (!goal) throw new GoalNotFoundError("Goal not found");
          const parentId = action.input.parentId || null;
          if (parentId) {
            if (!state.goals.some((g) => g.id === parentId))
              throw new GoalNotFoundError("Parent goal not found");
            if (
              parentId === goal.id ||
              collectSubtreeIds(state.goals, goal.id).has(parentId)
            )
              throw new InvalidParentError(
                "Cannot move a goal under itself or its descendant",
              );
          }
          goal.parentId = parentId;
          const without = state.goals.filter((g) => g.id !== goal.id);
          let index = without.length;
          if (action.input.insertBefore) {
            const i = without.findIndex(
              (g) => g.id === action.input.insertBefore,
            );
            if (i === -1)
              throw new GoalNotFoundError("insertBefore goal not found");
            index = i;
          }
          without.splice(index, 0, goal);
          state.goals = rebuildDepthFirst(without);
        },
      }),
    }),
  },
);
