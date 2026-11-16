export type ErrorCode =
  | "DUPLICATE_LINK_ID"
  | "LINK_NOT_FOUND"
  | "DUPLICATE_TOPIC"
  | "TOPIC_NOT_FOUND";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class DuplicateLinkIdError extends Error implements ReducerError {
  errorCode = "DUPLICATE_LINK_ID" as ErrorCode;
  constructor(message = "DuplicateLinkIdError") {
    super(message);
  }
}

export class LinkNotFoundError extends Error implements ReducerError {
  errorCode = "LINK_NOT_FOUND" as ErrorCode;
  constructor(message = "LinkNotFoundError") {
    super(message);
  }
}

export class DuplicateTopicError extends Error implements ReducerError {
  errorCode = "DUPLICATE_TOPIC" as ErrorCode;
  constructor(message = "DuplicateTopicError") {
    super(message);
  }
}

export class TopicNotFoundError extends Error implements ReducerError {
  errorCode = "TOPIC_NOT_FOUND" as ErrorCode;
  constructor(message = "TopicNotFoundError") {
    super(message);
  }
}

export const errors = {
  AddLink: { DuplicateLinkIdError },

  RemoveLink: { LinkNotFoundError },

  UpdateLinkType: { LinkNotFoundError },

  AddTopic: { DuplicateTopicError },

  RemoveTopic: { TopicNotFoundError },
};
