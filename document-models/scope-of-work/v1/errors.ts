/**
 * Error classes of version 1 of ScopeOfWork that code outside
 * the reducers declaring them throws or imports, kept from the generated
 * code. A reducer throws the classes its operation's context passes in errors.
 */
export type ErrorCode =
  | "AGENT_ALREADY_EXISTS"
  | "AGENT_NOT_FOUND"
  | "DELIVERABLE_ALREADY_EXISTS"
  | "INVALID_PROGRESS"
  | "DELIVERABLE_CLOSED"
  | "KEY_RESULT_ALREADY_EXISTS"
  | "INVALID_BUDGET_ANCHOR"
  | "DELIVERABLE_NOT_FOUND"
  | "SET_DELIVERABLE_NOT_FOUND"
  | "MILESTONE_ALREADY_EXISTS"
  | "MILESTONE_DELIVERABLE_ALREADY_EXISTS"
  | "PROJECT_ALREADY_EXISTS"
  | "INVALID_INITIAL_BUDGET"
  | "INVALID_BUDGET_UPDATE"
  | "PROJECT_NOT_FOUND"
  | "INVALID_PROJECT_MARGIN"
  | "INVALID_PROJECT_BUDGET"
  | "PROJECT_DELIVERABLE_ALREADY_EXISTS"
  | "INVALID_EXPENDITURE"
  | "KNOWLEDGE_REF_ALREADY_EXISTS"
  | "KNOWLEDGE_REF_NOT_FOUND"
  | "ROADMAP_ALREADY_EXISTS";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class AgentNotFoundError extends Error implements ReducerError {
  errorCode = "AGENT_NOT_FOUND" as ErrorCode;
  constructor(message = "AgentNotFoundError") {
    super(message);
  }
}

export class ProjectNotFoundError extends Error implements ReducerError {
  errorCode = "PROJECT_NOT_FOUND" as ErrorCode;
  constructor(message = "ProjectNotFoundError") {
    super(message);
  }
}
