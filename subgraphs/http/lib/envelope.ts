export interface RawAction {
  id?: string;
  timestampUtcMs?: string;
  scope?: string;
  type: string;
  input: Record<string, unknown>;
  context?: Record<string, unknown>;
}

/**
 * Fills the envelope fields a caller left out.
 *
 * The reactor does not run a batch in the order it was sent. On a document
 * that runs base-reducer 3 (every document created on Powerhouse 6.3) it sorts
 * a job's actions by `timestampUtcMs`, then by id. So the timestamps filled
 * here are one value, read once for the batch, and `uuid` must make ids that
 * increase in the order they are made, as `generateActionId()` does: the batch
 * then runs in the order given. A caller that supplies its own ids or
 * timestamps keeps that order itself.
 */
export function stampActions(
  actions: RawAction[],
  now: () => Date,
  uuid: () => string,
  defaultScope: string,
): RawAction[] {
  let at: string | undefined;
  const stamp = () => (at ??= now().toISOString());
  return actions.map((action) => ({
    ...action,
    id: action.id ? action.id : uuid(),
    timestampUtcMs: action.timestampUtcMs ? action.timestampUtcMs : stamp(),
    scope: action.scope ? action.scope : defaultScope,
  }));
}
