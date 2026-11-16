export type ErrorCode = "AGENT_ALREADY_EXISTS" | "AGENT_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class AgentAlreadyExistsError extends Error implements ReducerError {
  errorCode = "AGENT_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "AgentAlreadyExistsError") {
    super(message);
  }
}

export class AgentNotFoundError extends Error implements ReducerError {
  errorCode = "AGENT_NOT_FOUND" as ErrorCode;
  constructor(message = "AgentNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddAgent: { AgentAlreadyExistsError },

  RemoveAgent: { AgentNotFoundError },
};
