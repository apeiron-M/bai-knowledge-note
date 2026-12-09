/**
 * The KnowledgeNote linking operations of version 2: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddLinkInput,
  AddTopicInput,
  knowledgeNoteModel,
  RemoveLinkInput,
  RemoveTopicInput,
  UpdateLinkTypeInput,
} from "../definition.js";

export const knowledgeNoteLinking = knowledgeNoteModel.module("linking", {
  description: "Knowledge graph edges",
  operations: (scopes) => ({
    addLink: scopes.global({
      description: "Create a typed link to another note",
      input: AddLinkInput,
      errors: {
        DuplicateLinkIdError: {
          code: "DUPLICATE_LINK_ID",
          description: "A link with this OID already exists",
        },
      },
      reduce(state, _input, { action, errors: { DuplicateLinkIdError } }) {
        const existing = state.links.find((l) => l.id === action.input.id);
        if (existing) {
          throw new DuplicateLinkIdError("A link with this OID already exists");
        }
        state.links.push({
          id: action.input.id,
          targetDocumentId: action.input.targetDocumentId,
          targetTitle: action.input.targetTitle || null,
          linkType: action.input.linkType,
        });
      },
    }),
    removeLink: scopes.global({
      description: "Remove a link by ID",
      input: RemoveLinkInput,
      errors: {
        LinkNotFoundError: {
          code: "LINK_NOT_FOUND",
          description: "No link with this OID",
        },
      },
      reduce(state, _input, { action, errors: { LinkNotFoundError } }) {
        const index = state.links.findIndex((l) => l.id === action.input.id);
        if (index === -1) {
          throw new LinkNotFoundError("No link with this OID");
        }
        state.links.splice(index, 1);
      },
    }),
    updateLinkType: scopes.global({
      description: "Change a link's type",
      input: UpdateLinkTypeInput,
      errors: {
        LinkNotFoundError: {
          code: "LINK_NOT_FOUND",
          description: "No link with this OID",
        },
      },
      reduce(state, _input, { action, errors: { LinkNotFoundError } }) {
        const link = state.links.find((l) => l.id === action.input.id);
        if (!link) {
          throw new LinkNotFoundError("No link with this OID");
        }
        link.linkType = action.input.linkType;
      },
    }),
    addTopic: scopes.global({
      description: "Tag the note with a topic",
      input: AddTopicInput,
      errors: {
        DuplicateTopicError: {
          code: "DUPLICATE_TOPIC",
          description: "A topic with this name already exists on this note",
        },
      },
      reduce(state, _input, { action, errors: { DuplicateTopicError } }) {
        const duplicate = state.topics.find(
          (t) => t.name === action.input.name,
        );
        if (duplicate) {
          throw new DuplicateTopicError(
            "A topic with this name already exists on this note",
          );
        }
        state.topics.push({
          id: action.input.id,
          name: action.input.name,
          topicDocumentId: action.input.topicDocumentId || null,
        });
      },
    }),
    removeTopic: scopes.global({
      description: "Remove a topic tag by ID",
      input: RemoveTopicInput,
      errors: {
        TopicNotFoundError: {
          code: "TOPIC_NOT_FOUND",
          description: "No topic with this OID",
        },
      },
      reduce(state, _input, { action, errors: { TopicNotFoundError } }) {
        const index = state.topics.findIndex((t) => t.id === action.input.id);
        if (index === -1) {
          throw new TopicNotFoundError("No topic with this OID");
        }
        state.topics.splice(index, 1);
      },
    }),
  }),
});
