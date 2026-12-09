/**
 * The ScopeOfWork roadmaps operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddRoadmapInput,
  EditRoadmapInput,
  RemoveRoadmapInput,
  scopeOfWorkModel,
} from "../definition.js";
import { deleteDeliverables } from "../reducers/lookup.js";
import { applyInvariants } from "./projects.js";

import { isSet } from "../reducers/util.js";

export const scopeOfWorkRoadmaps = scopeOfWorkModel.module("roadmaps", {
  operations: (scopes) => ({
    addRoadmap: scopes.global({
      input: AddRoadmapInput,
      errors: {
        RoadmapAlreadyExistsError: {
          code: "ROADMAP_ALREADY_EXISTS",
          description: "A roadmap with this id already exists",
          template: "Roadmap with ID ${id} already exists",
        },
      },
      reduce(state, _input, { action, errors: { RoadmapAlreadyExistsError } }) {
        if (
          state.roadmaps.some((r) => String(r.id) === String(action.input.id))
        ) {
          throw new RoadmapAlreadyExistsError(
            `Roadmap with ID ${action.input.id} already exists`,
          );
        }

        const roadmap = {
          id: action.input.id,
          title: action.input.title,
          slug: action.input.slug || "",
          description: action.input.description || "",
          milestones: [],
        };

        state.roadmaps.push(roadmap);
      },
    }),
    removeRoadmap: scopes.global({
      input: RemoveRoadmapInput,
      reduce(state, _input, { action }) {
        const roadmap = state.roadmaps.find(
          (roadmap) => String(roadmap.id) === String(action.input.id),
        );
        if (!roadmap) {
          throw new Error("Roadmap not found");
        }

        // the milestones' deliverables go with the roadmap, wherever else they were listed
        deleteDeliverables(
          state,
          roadmap.milestones.flatMap(
            (milestone) => milestone.scope?.deliverables ?? [],
          ),
        );

        state.roadmaps = state.roadmaps.filter(
          (roadmap) => String(roadmap.id) !== String(action.input.id),
        );
        applyInvariants(state);
      },
    }),
    editRoadmap: scopes.global({
      description:
        "This operation allows a user to edit the details of a roadmap document, which outlines the structure ",
      input: EditRoadmapInput,
      reduce(state, _input, { action }) {
        const roadmap = state.roadmaps.find(
          (roadmap) => String(roadmap.id) === String(action.input.id),
        );
        if (!roadmap) {
          throw new Error("Roadmap not found");
        }

        const updatedRoadmap = {
          ...roadmap,
          title: isSet(action.input.title) ? action.input.title : roadmap.title,
          slug: isSet(action.input.slug) ? action.input.slug : roadmap.slug,
          description: isSet(action.input.description)
            ? action.input.description
            : roadmap.description,
        };

        state.roadmaps = state.roadmaps.map((roadmap) =>
          String(roadmap.id) === String(action.input.id)
            ? updatedRoadmap
            : roadmap,
        );
      },
    }),
  }),
});
