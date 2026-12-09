/**
 * The ScopeOfWork deliverables operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddDeliverableInput,
  AddKeyResultInput,
  EditDeliverableInput,
  EditKeyResultInput,
  LinkDeliverableGoalInput,
  RemoveDeliverableInput,
  RemoveKeyResultInput,
  scopeOfWorkModel,
  SetDeliverableBudgetAnchorProjectInput,
  SetDeliverableProgressInput,
} from "../definition.js";
import type { Deliverable, DeliverableStatus, Progress } from "../schema.js";

import { deleteDeliverables } from "../reducers/lookup.js";

import {
  binaryProgress,
  percentageProgress,
  storyPointsProgress,
} from "../reducers/progress.js";
import { applyInvariants } from "./projects.js";

import { isSet, round2 } from "../reducers/util.js";

export const scopeOfWorkDeliverables = scopeOfWorkModel.module("deliverables", {
  operations: (scopes) => ({
    addDeliverable: scopes.global({
      description: "This operation is used to create a new deliverable. ",
      input: AddDeliverableInput,
      errors: {
        DeliverableAlreadyExistsError: {
          code: "DELIVERABLE_ALREADY_EXISTS",
          description: "A deliverable with this id already exists",
          template: "Deliverable with ID ${id} already exists",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { DeliverableAlreadyExistsError } },
      ) {
        if (
          state.deliverables.some(
            (d) => String(d.id) === String(action.input.id),
          )
        ) {
          throw new DeliverableAlreadyExistsError(
            `Deliverable with ID ${action.input.id} already exists`,
          );
        }

        const deliverable: Deliverable = {
          id: action.input.id,
          owner: action.input.owner || null,
          icon: null,
          title: action.input.title || "",
          code: action.input.code || "",
          description: action.input.description || "",
          status: action.input.status || "DRAFT",
          workProgress: null,
          keyResults: [],
          goalRef: null,
          budgetAnchor: {
            project: "",
            unit: "Hours",
            unitCost: 0,
            quantity: 0,
            margin: 0,
            marginPinned: false,
          },
        };

        state.deliverables.push(deliverable);
      },
    }),
    removeDeliverable: scopes.global({
      input: RemoveDeliverableInput,
      reduce(state, _input, { action }) {
        const deliverable = state.deliverables.find(
          (deliverable) => String(deliverable.id) === String(action.input.id),
        );
        if (!deliverable) {
          throw new Error("Deliverable not found");
        }

        // unlinks it from every project and milestone scope, then deletes it
        deleteDeliverables(state, [action.input.id]);
        applyInvariants(state);
      },
    }),
    editDeliverable: scopes.global({
      description:
        "This operation allows a user to edit the core attributes of a deliverable, a concrete piece of work within a project or a milestone. Deliverables are the building blocks of execution, typically assigned to contributors or teams.",
      input: EditDeliverableInput,
      reduce(state, _input, { action }) {
        const deliverable = state.deliverables.find(
          (deliverable) => String(deliverable.id) === String(action.input.id),
        );
        if (!deliverable) {
          throw new Error("Deliverable not found");
        }

        const updatedDeliverable: Deliverable = {
          ...deliverable,
          owner:
            action.input.owner !== undefined
              ? action.input.owner
              : deliverable.owner,
          icon:
            action.input.icon !== undefined
              ? action.input.icon
              : deliverable.icon,
          title:
            action.input.title !== undefined
              ? (action.input.title ?? "")
              : deliverable.title,
          code:
            action.input.code !== undefined
              ? (action.input.code ?? "")
              : deliverable.code,
          description:
            action.input.description !== undefined
              ? (action.input.description ?? "")
              : deliverable.description,
          status:
            action.input.status !== undefined && action.input.status !== null
              ? action.input.status
              : deliverable.status,
        };

        state.deliverables = state.deliverables.map((deliverable) =>
          String(deliverable.id) === String(action.input.id)
            ? updatedDeliverable
            : deliverable,
        );
        applyInvariants(state);
      },
    }),
    setDeliverableProgress: scopes.global({
      input: SetDeliverableProgressInput,
      errors: {
        InvalidProgressError: {
          code: "INVALID_PROGRESS",
          description:
            "Percentage must be between 0 and 100; story points must be non-negative with completed not exceeding total",
          template: "Invalid progress value",
        },
        DeliverableClosedError: {
          code: "DELIVERABLE_CLOSED",
          description:
            "Progress cannot be recorded on a CANCELED or WONT_DO deliverable",
          template: "Deliverable ${id} is closed",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { DeliverableClosedError, InvalidProgressError } },
      ) {
        const deliverable = state.deliverables.find(
          (deliverable) => String(deliverable.id) === String(action.input.id),
        );
        if (!deliverable) {
          throw new Error("Deliverable not found");
        }
        if (
          deliverable.status === "CANCELED" ||
          deliverable.status === "WONT_DO"
        ) {
          throw new DeliverableClosedError(
            `Deliverable ${action.input.id} is closed`,
          );
        }

        const input = action.input.workProgress;
        let workProgress = deliverable.workProgress;
        if (input) {
          if (isSet(input.percentage)) {
            if (input.percentage < 0 || input.percentage > 100) {
              throw new InvalidProgressError(
                "Percentage must be between 0 and 100",
              );
            }
            workProgress = percentageProgress(round2(input.percentage));
          } else if (input.storyPoints) {
            const { total, completed } = input.storyPoints;
            if (total < 0 || completed < 0 || completed > total) {
              throw new InvalidProgressError(
                "Story points must be non-negative and completed cannot exceed total",
              );
            }
            workProgress = storyPointsProgress(total, completed);
          } else if (isSet(input.done)) {
            workProgress = binaryProgress(input.done);
          }
        }

        const status: DeliverableStatus = isCompleted(workProgress)
          ? "DELIVERED"
          : "IN_PROGRESS";
        const updatedDeliverable: Deliverable = {
          ...deliverable,
          workProgress,
          status,
        };

        state.deliverables = state.deliverables.map((deliverable) =>
          String(deliverable.id) === String(action.input.id)
            ? updatedDeliverable
            : deliverable,
        );
        applyInvariants(state);
      },
    }),
    addKeyResult: scopes.global({
      description:
        "This operation allows a user to add a key result to a specific deliverable. Key results are measurable outcomes or indicators that help track progress on a deliverable. ",
      input: AddKeyResultInput,
      errors: {
        KeyResultAlreadyExistsError: {
          code: "KEY_RESULT_ALREADY_EXISTS",
          description:
            "A key result with this id already exists on the deliverable",
          template: "Key result with ID ${id} already exists",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { KeyResultAlreadyExistsError } },
      ) {
        const updatedDeliverable = state.deliverables.find(
          (deliverable) =>
            String(deliverable.id) === String(action.input.deliverableId),
        );
        if (!updatedDeliverable) {
          throw new Error("Deliverable not found");
        }
        if (
          updatedDeliverable.keyResults.some(
            (keyResult) => String(keyResult.id) === String(action.input.id),
          )
        ) {
          throw new KeyResultAlreadyExistsError(
            `Key result with ID ${action.input.id} already exists`,
          );
        }

        updatedDeliverable.keyResults.push({
          id: action.input.id,
          title: action.input.title || "",
          link: action.input.link || "",
        });
      },
    }),
    removeKeyResult: scopes.global({
      input: RemoveKeyResultInput,
      reduce(state, _input, { action }) {
        const updatedDeliverable = state.deliverables.find(
          (deliverable) =>
            String(deliverable.id) === String(action.input.deliverableId),
        );
        if (!updatedDeliverable) {
          throw new Error("Deliverable not found");
        }

        updatedDeliverable.keyResults = updatedDeliverable.keyResults.filter(
          (keyResult) => String(keyResult.id) !== String(action.input.id),
        );
      },
    }),
    editKeyResult: scopes.global({
      input: EditKeyResultInput,
      reduce(state, _input, { action }) {
        const updatedDeliverable = state.deliverables.find(
          (deliverable) =>
            String(deliverable.id) === String(action.input.deliverableId),
        );
        if (!updatedDeliverable) {
          throw new Error("Deliverable not found");
        }

        updatedDeliverable.keyResults = updatedDeliverable.keyResults.map(
          (keyResult) =>
            String(keyResult.id) === String(action.input.id)
              ? {
                  ...keyResult,
                  title: isSet(action.input.title)
                    ? action.input.title
                    : keyResult.title,
                  link: isSet(action.input.link)
                    ? action.input.link
                    : keyResult.link,
                }
              : keyResult,
        );
      },
    }),
    setDeliverableBudgetAnchorProject: scopes.global({
      description:
        "Updates a deliverable's quote: unit, unit cost, quantity and margin (all zero or positive, two decimals). A provided margin is pinned unless `marginPinned: false`; `marginPinned` on its own pins or releases the current margin. Budgets and progress are re-derived.",
      input: SetDeliverableBudgetAnchorProjectInput,
      errors: {
        InvalidBudgetAnchorError: {
          code: "INVALID_BUDGET_ANCHOR",
          description: "unitCost, quantity and margin must be zero or positive",
          template: "Budget anchor values must be zero or positive",
        },
      },
      reduce(state, _input, { action, errors: { InvalidBudgetAnchorError } }) {
        const foundDeliverable = state.deliverables.find(
          (deliverable) =>
            String(deliverable.id) === String(action.input.deliverableId),
        );
        if (!foundDeliverable) {
          throw new Error("Deliverable not found");
        }

        const { project, unit, unitCost, quantity, margin, marginPinned } =
          action.input;
        if ((unitCost ?? 0) < 0 || (quantity ?? 0) < 0 || (margin ?? 0) < 0) {
          throw new InvalidBudgetAnchorError(
            "Budget anchor values must be zero or positive",
          );
        }

        // only the anchor's own fields are written; the input's deliverableId never leaks in.
        // A margin typed by a person is pinned unless told otherwise; `marginPinned: false` releases it
        // so a fixed project budget can derive it again.
        const current = foundDeliverable.budgetAnchor ?? {
          project: "",
          unit: "Hours" as const,
          unitCost: 0,
          quantity: 0,
          margin: 0,
          marginPinned: false,
        };
        foundDeliverable.budgetAnchor = {
          project: project !== undefined ? project : current.project,
          unit: isSet(unit) ? unit : current.unit,
          unitCost: isSet(unitCost) ? round2(unitCost) : current.unitCost,
          quantity: isSet(quantity) ? round2(quantity) : current.quantity,
          margin: isSet(margin) ? round2(margin) : current.margin,
          marginPinned: isSet(marginPinned)
            ? marginPinned
            : isSet(margin)
              ? true
              : (current.marginPinned ?? false),
        };

        applyInvariants(state);
      },
    }),
    linkDeliverableGoal: scopes.global({
      description:
        "Link (or unlink) the WBS goal whose subtree delivers this deliverable.",
      input: LinkDeliverableGoalInput,
      errors: {
        DeliverableNotFoundError: {
          code: "DELIVERABLE_NOT_FOUND",
          description:
            "No deliverable with this id exists in the scope of work",
          template: "Deliverable ${deliverableId} not found",
        },
      },
      reduce(state, _input, { action, errors: { DeliverableNotFoundError } }) {
        const deliverable = state.deliverables.find(
          (d) => String(d.id) === String(action.input.deliverableId),
        );
        if (!deliverable) {
          throw new DeliverableNotFoundError(
            `Deliverable ${action.input.deliverableId} not found`,
          );
        }
        // A missing or null goalRef unlinks — the same setter style as the
        // project's LINK_PROJECT_WBS, so the vault clears it without a second op.
        deliverable.goalRef = action.input.goalRef || null;
      },
    }),
  }),
});

/** Delivered when the binary flag is set, the percentage hits 100, or every story point is done. */
const isCompleted = (progress: Progress | null | undefined): boolean =>
  isSet(progress) &&
  (progress.done === true ||
    progress.value === 100 ||
    (isSet(progress.total) &&
      progress.total > 0 &&
      progress.completed === progress.total));
