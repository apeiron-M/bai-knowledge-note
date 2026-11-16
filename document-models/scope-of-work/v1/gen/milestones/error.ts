export type ErrorCode =
  | "MILESTONE_ALREADY_EXISTS"
  | "MILESTONE_DELIVERABLE_ALREADY_EXISTS";

export interface ReducerError {
  errorCode: ErrorCode;
}

export class MilestoneAlreadyExistsError extends Error implements ReducerError {
  errorCode = "MILESTONE_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "MilestoneAlreadyExistsError") {
    super(message);
  }
}

export class MilestoneDeliverableAlreadyExistsError
  extends Error
  implements ReducerError
{
  errorCode = "MILESTONE_DELIVERABLE_ALREADY_EXISTS" as ErrorCode;
  constructor(message = "MilestoneDeliverableAlreadyExistsError") {
    super(message);
  }
}

export const errors = {
  AddMilestone: { MilestoneAlreadyExistsError },

  AddMilestoneDeliverable: { MilestoneDeliverableAlreadyExistsError },
};
