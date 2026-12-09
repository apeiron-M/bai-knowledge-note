/**
 * The Work Breakdown Structure documentation operations of version 1: their errors and reducers.
 * Migrated from the reducers of the legacy document model by ph migrate.
 */
import {
  AddNoteInput,
  RemoveNoteInput,
  SetOwnerInput,
  SetProjectRefInput,
  SetReferencesInput,
  SetSowProjectRefInput,
  workBreakdownStructureModel,
} from "../definition.js";

export const workBreakdownStructureDocumentation =
  workBreakdownStructureModel.module("documentation", {
    operations: (scopes) => ({
      addNote: scopes.global({
        input: AddNoteInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
          DuplicateNoteIdError: {
            code: "DUPLICATE_NOTE_ID",
            description: "A note with this id already exists on the goal",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { DuplicateNoteIdError, GoalNotFoundError } },
        ) {
          const g = state.goals.find((g) => g.id === action.input.goalId);
          if (!g) throw new GoalNotFoundError("Goal not found");
          if (g.notes.some((n) => n.id === action.input.noteId))
            throw new DuplicateNoteIdError("Note id already exists");
          g.notes.push({
            id: action.input.noteId,
            note: action.input.note,
            author: action.input.author || null,
            timestamp: action.input.timestamp || null,
          });
        },
      }),
      removeNote: scopes.global({
        input: RemoveNoteInput,
        errors: {
          GoalNotFoundError: {
            code: "GOAL_NOT_FOUND",
            description: "No goal with this id",
          },
          NoteNotFoundError: {
            code: "NOTE_NOT_FOUND",
            description: "No note with this id on the goal",
          },
        },
        reduce(
          state,
          _input,
          { action, errors: { GoalNotFoundError, NoteNotFoundError } },
        ) {
          const g = state.goals.find((g) => g.id === action.input.goalId);
          if (!g) throw new GoalNotFoundError("Goal not found");
          const i = g.notes.findIndex((n) => n.id === action.input.noteId);
          if (i === -1) throw new NoteNotFoundError("Note not found");
          g.notes.splice(i, 1);
        },
      }),
      setOwner: scopes.global({
        input: SetOwnerInput,
        reduce(state, _input, { action }) {
          state.owner = action.input.owner || null;
        },
      }),
      setReferences: scopes.global({
        input: SetReferencesInput,
        reduce(state, _input, { action }) {
          state.references = action.input.references;
        },
      }),
      setProjectRef: scopes.global({
        input: SetProjectRefInput,
        reduce(state, _input, { action }) {
          state.projectRef = action.input.projectRef || null;
        },
      }),
      setSowProjectRef: scopes.global({
        description:
          "Link (or unlink) the scope-of-work project this work breakdown structure delivers — the SoW document and the envelope inside it.",
        input: SetSowProjectRefInput,
        reduce(state, _input, { action }) {
          // A missing or null pair unlinks; the same setter style as
          // setProjectRef, so the vault clears it without a second operation.
          state.sowRef = action.input.sowRef || null;
          state.sowProjectId = action.input.sowProjectId || null;
        },
      }),
    }),
  });
