/**
 * The Moc moc-management operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddChildMocInput,
  AddCoreIdeaInput,
  AddOpenQuestionInput,
  AddTensionInput,
  CreateMocInput,
  mocModel,
  RemoveChildMocInput,
  RemoveCoreIdeaInput,
  RemoveOpenQuestionInput,
  RemoveTensionInput,
  ReorderCoreIdeasInput,
  SetMetadataFieldInput,
  UpdateCoreIdeaInput,
  UpdateDescriptionInput,
  UpdateOrientationInput,
} from "../definition.js";

export const mocMocManagement = mocModel.module("moc-management", {
  description: "MOC lifecycle and content operations",
  operations: (scopes) => ({
    createMoc: scopes.global({
      description: "Initialize a new Map of Content",
      input: CreateMocInput,
      reduce(state, _input, { action }) {
        state.title = action.input.title;
        state.description = action.input.description;
        state.orientation = action.input.orientation;
        state.tier = action.input.tier;
        state.parentRef = action.input.parentRef || null;
        state.createdAt = action.input.createdAt;
        state.updatedAt = action.input.createdAt;
      },
    }),
    updateOrientation: scopes.global({
      description: "Update the synthesis paragraph",
      input: UpdateOrientationInput,
      reduce(state, _input, { action }) {
        state.orientation = action.input.orientation;
        state.updatedAt = action.input.updatedAt;
      },
    }),
    updateDescription: scopes.global({
      description: "Update the progressive disclosure summary",
      input: UpdateDescriptionInput,
      reduce(state, _input, { action }) {
        state.description = action.input.description;
        state.updatedAt = action.input.updatedAt;
      },
    }),
    addCoreIdea: scopes.global({
      description: "Add a note to Core Ideas with context phrase",
      input: AddCoreIdeaInput,
      errors: {
        DuplicateCoreIdeaError: {
          code: "DUPLICATE_CORE_IDEA",
          description: "This note is already in Core Ideas",
        },
      },
      reduce(state, _input, { action, errors: { DuplicateCoreIdeaError } }) {
        const existing = state.coreIdeas.find(
          (c) => c.noteRef === action.input.noteRef,
        );
        if (existing) {
          throw new DuplicateCoreIdeaError(
            "This note is already in Core Ideas",
          );
        }
        state.coreIdeas.push({
          id: action.input.id,
          noteRef: action.input.noteRef,
          contextPhrase: action.input.contextPhrase,
          sortOrder: action.input.sortOrder,
          addedAt: action.input.addedAt,
          addedBy: action.input.addedBy || null,
        });
        state.noteCount = (state.noteCount || 0) + 1;
      },
    }),
    updateCoreIdea: scopes.global({
      description: "Update a core idea's context phrase or order",
      input: UpdateCoreIdeaInput,
      errors: {
        CoreIdeaNotFoundError: {
          code: "CORE_IDEA_NOT_FOUND",
          description: "Core idea not found",
        },
      },
      reduce(state, _input, { action, errors: { CoreIdeaNotFoundError } }) {
        const idea = state.coreIdeas.find((c) => c.id === action.input.id);
        if (!idea) {
          throw new CoreIdeaNotFoundError("Core idea not found");
        }
        if (action.input.contextPhrase)
          idea.contextPhrase = action.input.contextPhrase;
        if (
          action.input.sortOrder !== undefined &&
          action.input.sortOrder !== null
        )
          idea.sortOrder = action.input.sortOrder;
      },
    }),
    removeCoreIdea: scopes.global({
      description: "Remove a note from Core Ideas",
      input: RemoveCoreIdeaInput,
      errors: {
        CoreIdeaNotFoundError: {
          code: "CORE_IDEA_NOT_FOUND",
          description: "Core idea not found",
        },
      },
      reduce(state, _input, { action, errors: { CoreIdeaNotFoundError } }) {
        const index = state.coreIdeas.findIndex(
          (c) => c.id === action.input.id,
        );
        if (index === -1) {
          throw new CoreIdeaNotFoundError("Core idea not found");
        }
        state.coreIdeas.splice(index, 1);
        state.noteCount = Math.max(0, (state.noteCount || 0) - 1);
      },
    }),
    reorderCoreIdeas: scopes.global({
      description: "Reorder core ideas by providing ordered IDs",
      input: ReorderCoreIdeasInput,
      reduce(state, _input, { action }) {
        const reordered = action.input.ids
          .map((id, i) => {
            const idea = state.coreIdeas.find((c) => c.id === id);
            if (idea) idea.sortOrder = i;
            return idea;
          })
          .filter((idea): idea is NonNullable<typeof idea> => Boolean(idea));
        state.coreIdeas = reordered;
      },
    }),
    addTension: scopes.global({
      description: "Add an unresolved tension",
      input: AddTensionInput,
      reduce(state, _input, { action }) {
        state.tensions.push({
          id: action.input.id,
          description: action.input.description,
          involvedRefs: action.input.involvedRefs,
          addedAt: action.input.addedAt,
        });
      },
    }),
    removeTension: scopes.global({
      description: "Remove a resolved or dissolved tension",
      input: RemoveTensionInput,
      errors: {
        TensionNotFoundError: {
          code: "TENSION_NOT_FOUND",
          description: "Tension not found",
        },
      },
      reduce(state, _input, { action, errors: { TensionNotFoundError } }) {
        const index = state.tensions.findIndex((t) => t.id === action.input.id);
        if (index === -1) {
          throw new TensionNotFoundError("Tension not found");
        }
        state.tensions.splice(index, 1);
      },
    }),
    addOpenQuestion: scopes.global({
      description: "Add an unexplored direction",
      input: AddOpenQuestionInput,
      reduce(state, _input, { action }) {
        state.openQuestions.push(action.input.question);
      },
    }),
    removeOpenQuestion: scopes.global({
      description: "Remove an open question",
      input: RemoveOpenQuestionInput,
      reduce(state, _input, { action }) {
        state.openQuestions = state.openQuestions.filter(
          (q) => q !== action.input.question,
        );
      },
    }),
    addChildMoc: scopes.global({
      description: "Add a child MOC reference",
      input: AddChildMocInput,
      errors: {
        DuplicateChildMocError: {
          code: "DUPLICATE_CHILD_MOC",
          description: "This child MOC is already linked",
        },
      },
      reduce(state, _input, { action, errors: { DuplicateChildMocError } }) {
        if (state.childRefs.includes(action.input.childRef)) {
          throw new DuplicateChildMocError("This child MOC is already linked");
        }
        state.childRefs.push(action.input.childRef);
      },
    }),
    removeChildMoc: scopes.global({
      description: "Remove a child MOC reference",
      input: RemoveChildMocInput,
      reduce(state, _input, { action }) {
        state.childRefs = state.childRefs.filter(
          (r) => r !== action.input.childRef,
        );
      },
    }),
    setMetadataField: scopes.global({
      description:
        "Set a whitelisted string metadata field on the MoC. Currently only `version`, which records the Powerhouse stack release the MoC's knowledge is registered against.",
      input: SetMetadataFieldInput,
      errors: {
        InvalidMetadataFieldError: {
          code: "INVALID_METADATA_FIELD",
          description:
            "The supplied field name is not a recognized string metadata field.",
        },
      },
      reduce(state, _input, { action, errors: { InvalidMetadataFieldError } }) {
        const STRING_METADATA_FIELDS = ["version"] as const;
        const { field, value } = action.input;
        const stringField = STRING_METADATA_FIELDS.find((f) => f === field);
        if (!stringField) {
          throw new InvalidMetadataFieldError(
            `"${field}" is not a recognized string metadata field`,
          );
        }
        state[stringField] = value || null;
        state.updatedAt = action.input.updatedAt;
      },
    }),
  }),
});
