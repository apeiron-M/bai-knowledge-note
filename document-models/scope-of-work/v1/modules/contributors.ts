/**
 * The ScopeOfWork contributors operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddAgentInput,
  EditAgentInput,
  RemoveAgentInput,
  scopeOfWorkModel,
} from "../definition.js";
import { AgentNotFoundError } from "../errors.js";
import type { Agent } from "../schema.js";

export const scopeOfWorkContributors = scopeOfWorkModel.module("contributors", {
  operations: (scopes) => ({
    addAgent: scopes.global({
      input: AddAgentInput,
      errors: {
        AgentAlreadyExistsError: {
          code: "AGENT_ALREADY_EXISTS",
          description: "An agent with this id already exists",
          template: "Agent with ID ${id} already exists",
        },
      },
      reduce(state, _input, { action, errors: { AgentAlreadyExistsError } }) {
        const existingAgent = state.contributors.find(
          (agent) => agent.id === action.input.id,
        );
        if (existingAgent) {
          throw new AgentAlreadyExistsError(
            `Agent with ID ${action.input.id} already exists`,
          );
        }

        const agent = {
          id: action.input.id,
          name: action.input.name,
          icon: action.input.icon || null,
          description: action.input.description || null,
        };

        state.contributors.push(agent);
      },
    }),
    removeAgent: scopes.global({
      input: RemoveAgentInput,
      errors: {
        AgentNotFoundError: {
          code: "AGENT_NOT_FOUND",
          description: "The specified agent was not found",
          template: "Agent with ID ${id} not found",
        },
      },
      reduce(state, _input, { action }) {
        const agentIndex = state.contributors.findIndex(
          (agent) => agent.id === action.input.id,
        );
        if (agentIndex === -1) {
          throw new AgentNotFoundError(
            `Agent with ID ${action.input.id} not found`,
          );
        }

        state.contributors.splice(agentIndex, 1);

        // an agent that no longer exists cannot own or coordinate anything
        for (const deliverable of state.deliverables) {
          if (deliverable.owner === action.input.id) {
            deliverable.owner = null;
          }
        }
        for (const project of state.projects) {
          if (project.projectOwner === action.input.id) {
            project.projectOwner = null;
          }
        }
        for (const roadmap of state.roadmaps) {
          for (const milestone of roadmap.milestones) {
            milestone.coordinators = milestone.coordinators.filter(
              (coordinatorId) => coordinatorId !== action.input.id,
            );
          }
        }
      },
    }),
    editAgent: scopes.global({
      input: EditAgentInput,
      reduce(state, _input, { action }) {
        const agentIndex = state.contributors.findIndex(
          (agent) => agent.id === action.input.id,
        );
        if (agentIndex === -1) {
          throw new AgentNotFoundError(
            `Agent with ID ${action.input.id} not found`,
          );
        }

        const existingAgent = state.contributors[agentIndex];
        const updatedAgent = {
          ...existingAgent,
          name:
            action.input.name !== undefined
              ? action.input.name
              : existingAgent.name,
          icon:
            action.input.icon !== undefined
              ? action.input.icon
              : existingAgent.icon,
          description:
            action.input.description !== undefined
              ? action.input.description
              : existingAgent.description,
        };

        state.contributors[agentIndex] = updatedAgent as Agent;
      },
    }),
  }),
});
