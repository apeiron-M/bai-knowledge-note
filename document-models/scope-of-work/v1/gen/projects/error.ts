export type ErrorCode =
  | "PROJECT_ALREADY_EXISTS"
  | "INVALID_INITIAL_BUDGET"
  | "INVALID_BUDGET_UPDATE"
  | "PROJECT_NOT_FOUND"
  | "INVALID_PROJECT_MARGIN"
  | "INVALID_PROJECT_BUDGET"
  | "PROJECT_DELIVERABLE_ALREADY_EXISTS"
  | "INVALID_EXPENDITURE"
  | "KNOWLEDGE_REF_ALREADY_EXISTS"
  | "KNOWLEDGE_REF_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class ProjectAlreadyExistsError extends Error implements ReducerError {
  errorCode = "PROJECT_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "ProjectAlreadyExistsError") {
    super(message);
  }
}

export class InvalidInitialBudgetError extends Error implements ReducerError {
  errorCode = "INVALID_INITIAL_BUDGET" as ErrorCode;
  constructor(message = "InvalidInitialBudgetError") {
    super(message);
  }
}

export class InvalidBudgetUpdateError extends Error implements ReducerError {
  errorCode = "INVALID_BUDGET_UPDATE" as ErrorCode;
  constructor(message = "InvalidBudgetUpdateError") {
    super(message);
  }
}

export class ProjectNotFoundError extends Error implements ReducerError {
  errorCode = "PROJECT_NOT_FOUND" as ErrorCode;
  constructor(message = "ProjectNotFoundError") {
    super(message);
  }
}

export class InvalidProjectMarginError extends Error implements ReducerError {
  errorCode = "INVALID_PROJECT_MARGIN" as ErrorCode;
  constructor(message = "InvalidProjectMarginError") {
    super(message);
  }
}

export class InvalidProjectBudgetError extends Error implements ReducerError {
  errorCode = "INVALID_PROJECT_BUDGET" as ErrorCode;
  constructor(message = "InvalidProjectBudgetError") {
    super(message);
  }
}

export class ProjectDeliverableAlreadyExistsError
  extends Error
  implements ReducerError
{
  errorCode = "PROJECT_DELIVERABLE_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "ProjectDeliverableAlreadyExistsError") {
    super(message);
  }
}

export class InvalidExpenditureError extends Error implements ReducerError {
  errorCode = "INVALID_EXPENDITURE" as ErrorCode;
  constructor(message = "InvalidExpenditureError") {
    super(message);
  }
}

export class KnowledgeRefAlreadyExistsError
  extends Error
  implements ReducerError
{
  errorCode = "KNOWLEDGE_REF_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "KnowledgeRefAlreadyExistsError") {
    super(message);
  }
}

export class KnowledgeRefNotFoundError extends Error implements ReducerError {
  errorCode = "KNOWLEDGE_REF_NOT_FOUND" as ErrorCode;
  constructor(message = "KnowledgeRefNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddProject: { ProjectAlreadyExistsError, InvalidInitialBudgetError },

  UpdateProject: { InvalidBudgetUpdateError },

  RemoveProject: { ProjectNotFoundError },

  SetProjectMargin: { InvalidProjectMarginError },

  SetProjectTotalBudget: { InvalidProjectBudgetError },

  AddProjectDeliverable: { ProjectDeliverableAlreadyExistsError },

  SetProjectExpenditure: { InvalidExpenditureError },

  AddProjectKnowledgeRef: { KnowledgeRefAlreadyExistsError },

  RemoveProjectKnowledgeRef: { KnowledgeRefNotFoundError },
};
