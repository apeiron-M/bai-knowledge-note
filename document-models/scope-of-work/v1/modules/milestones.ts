/**
 * The ScopeOfWork milestones operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddCoordinatorInput,
  AddMilestoneDeliverableInput,
  AddMilestoneInput,
  EditMilestoneInput,
  RemoveCoordinatorInput,
  RemoveMilestoneDeliverableInput,
  RemoveMilestoneInput,
  scopeOfWorkModel,
} from "../definition.js";
import type { Deliverable } from "../schema.js";
import { deleteDeliverables, findMilestone } from "../reducers/lookup.js";

import { percentageProgress } from "../reducers/progress.js";
import { applyInvariants } from "./projects.js";

import { isSet } from "../reducers/util.js";

export const scopeOfWorkMilestones = scopeOfWorkModel.module("milestones", {
  operations: (scopes) => ({
    addMilestone: scopes.global({
      input: AddMilestoneInput,
      errors: {
        MilestoneAlreadyExistsError: {
          code: "MILESTONE_ALREADY_EXISTS",
          description: "A milestone with this id already exists",
          template: "Milestone with ID ${id} already exists",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { MilestoneAlreadyExistsError } },
      ) {
        const foundRoadmap = state.roadmaps.find(
          (roadmap) => String(roadmap.id) === String(action.input.roadmapId),
        );
        if (!foundRoadmap) {
          throw new Error("Roadmap not found");
        }
        if (findMilestone(state, action.input.id)) {
          throw new MilestoneAlreadyExistsError(
            `Milestone with ID ${action.input.id} already exists`,
          );
        }

        const milestone = {
          id: action.input.id,
          sequenceCode: action.input.sequenceCode || "",
          title: action.input.title || "",
          description: action.input.description || "",
          deliveryTarget: action.input.deliveryTarget || "",
          coordinators: [],
          scope: {
            deliverables: [],
            status: "DRAFT" as const,
            progress: percentageProgress(0),
            deliverablesCompleted: {
              total: 0,
              completed: 0,
            },
          },
          budget: 0,
        };

        foundRoadmap.milestones.push(milestone);
        state.roadmaps = state.roadmaps.map((roadmap) => {
          return String(roadmap.id) === String(action.input.roadmapId)
            ? foundRoadmap
            : roadmap;
        });
      },
    }),
    removeMilestone: scopes.global({
      input: RemoveMilestoneInput,
      reduce(state, _input, { action }) {
        const foundRoadmap = state.roadmaps.find(
          (roadmap) => String(roadmap.id) === String(action.input.roadmapId),
        );
        if (!foundRoadmap) {
          throw new Error("Roadmap not found");
        }

        const foundMilestone = foundRoadmap.milestones.find(
          (milestone) => String(milestone.id) === String(action.input.id),
        );
        if (!foundMilestone) {
          throw new Error("Milestone not found");
        }

        // the milestone's deliverables go with it, wherever else they were listed
        deleteDeliverables(state, [
          ...(foundMilestone.scope?.deliverables ?? []),
        ]);

        foundRoadmap.milestones = foundRoadmap.milestones.filter(
          (milestone) => String(milestone.id) !== String(action.input.id),
        );
        state.roadmaps = state.roadmaps.map((roadmap) => {
          return String(roadmap.id) === String(foundRoadmap.id)
            ? foundRoadmap
            : roadmap;
        });
        applyInvariants(state);
      },
    }),
    editMilestone: scopes.global({
      input: EditMilestoneInput,
      reduce(state, _input, { action }) {
        const foundRoadmap = state.roadmaps.find(
          (roadmap) => String(roadmap.id) === String(action.input.roadmapId),
        );
        if (!foundRoadmap) {
          throw new Error("Roadmap not found");
        }

        const foundMilestone = foundRoadmap.milestones.find(
          (milestone) => String(milestone.id) === String(action.input.id),
        );
        if (!foundMilestone) {
          throw new Error("Milestone not found");
        }

        const { input } = action;
        const updatedMilestone = {
          ...foundMilestone,
          sequenceCode: isSet(input.sequenceCode)
            ? input.sequenceCode
            : foundMilestone.sequenceCode,
          title: isSet(input.title) ? input.title : foundMilestone.title,
          description: isSet(input.description)
            ? input.description
            : foundMilestone.description,
          deliveryTarget: isSet(input.deliveryTarget)
            ? input.deliveryTarget
            : foundMilestone.deliveryTarget,
        };

        foundRoadmap.milestones = foundRoadmap.milestones.map((milestone) =>
          String(milestone.id) === String(action.input.id)
            ? updatedMilestone
            : milestone,
        );
        state.roadmaps = state.roadmaps.map((roadmap) => {
          return String(roadmap.id) === String(action.input.roadmapId)
            ? foundRoadmap
            : roadmap;
        });
      },
    }),
    addCoordinator: scopes.global({
      description:
        "This operation allows a user to assign a contributor as a coordinator for a specific milestone. Coordinators are the people responsible for ensuring the milestone gets delivered; they're often leads, facilitators, or project managers.\n\n",
      input: AddCoordinatorInput,
      reduce(state, _input, { action }) {
        const found = findMilestone(state, action.input.milestoneId);
        if (!found) {
          throw new Error(
            `Roadmap with milestone ${action.input.milestoneId} not found`,
          );
        }
        const { roadmap: foundRoadmap, milestone: foundMilestone } = found;

        if (!foundMilestone.coordinators.includes(action.input.id)) {
          foundMilestone.coordinators.push(action.input.id);
        }

        state.roadmaps = state.roadmaps.map((roadmap) => {
          return String(roadmap.id) === String(foundRoadmap.id)
            ? foundRoadmap
            : roadmap;
        });
      },
    }),
    removeCoordinator: scopes.global({
      input: RemoveCoordinatorInput,
      reduce(state, _input, { action }) {
        const found = findMilestone(state, action.input.milestoneId);
        if (!found) {
          throw new Error(
            `Roadmap with milestone ${action.input.milestoneId} not found`,
          );
        }
        const { roadmap: foundRoadmap, milestone: foundMilestone } = found;

        foundMilestone.coordinators = foundMilestone.coordinators.filter(
          (coordinatorId) => coordinatorId !== action.input.id,
        );

        state.roadmaps = state.roadmaps.map((roadmap) => {
          return String(roadmap.id) === String(foundRoadmap.id)
            ? foundRoadmap
            : roadmap;
        });
      },
    }),
    addMilestoneDeliverable: scopes.global({
      input: AddMilestoneDeliverableInput,
      errors: {
        MilestoneDeliverableAlreadyExistsError: {
          code: "MILESTONE_DELIVERABLE_ALREADY_EXISTS",
          description: "A deliverable with this id already exists",
          template: "Deliverable with ID ${deliverableId} already exists",
        },
      },
      reduce(
        state,
        _input,
        { action, errors: { MilestoneDeliverableAlreadyExistsError } },
      ) {
        // resolve the target first: a throw after mutating would leave an orphan deliverable behind
        const found = findMilestone(state, action.input.milestoneId);
        if (!found) {
          throw new Error("Milestone not found");
        }
        const { milestone: foundMilestone } = found;
        if (!foundMilestone.scope) {
          throw new Error("Milestone deliverable set not found");
        }
        if (
          state.deliverables.some(
            (d) => String(d.id) === String(action.input.deliverableId),
          )
        ) {
          throw new MilestoneDeliverableAlreadyExistsError(
            `Deliverable with ID ${action.input.deliverableId} already exists`,
          );
        }

        const newDeliverable: Deliverable = {
          id: action.input.deliverableId,
          owner: "",
          icon: "",
          title: action.input.title,
          code: "",
          description: "",
          status: "DRAFT",
          workProgress: percentageProgress(0),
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

        state.deliverables.push(newDeliverable);
        foundMilestone.scope.deliverables.push(newDeliverable.id);
        applyInvariants(state);
      },
    }),
    removeMilestoneDeliverable: scopes.global({
      input: RemoveMilestoneDeliverableInput,
      reduce(state, _input, { action }) {
        const found = findMilestone(state, action.input.milestoneId);
        if (!found) {
          throw new Error("Roadmap not found");
        }
        const { milestone: foundMilestone } = found;
        if (!foundMilestone.scope) {
          throw new Error("Milestone deliverable set not found");
        }
        foundMilestone.scope.deliverables =
          foundMilestone.scope.deliverables.filter(
            (deliverableId) => deliverableId !== action.input.deliverableId,
          );

        state.deliverables = state.deliverables.map((deliverable) => {
          return String(deliverable.id) === String(action.input.deliverableId)
            ? {
                ...deliverable,
                budgetAnchor: {
                  project: "",
                  unit: deliverable.budgetAnchor?.unit || "Hours",
                  unitCost: deliverable.budgetAnchor?.unitCost || 0,
                  quantity: deliverable.budgetAnchor?.quantity || 0,
                  margin: deliverable.budgetAnchor?.margin || 0,
                  marginPinned: deliverable.budgetAnchor?.marginPinned ?? false,
                },
              }
            : deliverable;
        });
        applyInvariants(state);
      },
    }),
  }),
});
