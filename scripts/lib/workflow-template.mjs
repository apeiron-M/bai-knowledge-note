// A workflow and its connection as a replayable, model-agnostic template:
// the documents' own operations with every concrete value replaced by a
// placeholder. The desktop app instantiates it per vault (spec §4.5, §7.5).
// Model-agnostic because nothing here knows the operations' shapes beyond
// the few whose values are environment-specific; a new field in the models
// rides along untouched.

const HISTORY = new Set([
  "CREATE_DOCUMENT", // the instantiator creates the document itself
  "UPGRADE_DOCUMENT", // likewise: a fresh document starts at the installed version
  "SET_LAST_TEST", // test history
  "RECORD_CHECK_RESULT", // the runtime's own check results
  "SET_ACCOUNT_LABEL", // derived by the runtime from a check
]);

/**
 * The run policy every pipeline publishes with. Since Powerhouse 6.2.3-dev.50 the
 * workflow runtime enforces the policy, and a new workflow document starts as
 * QUEUE / runTimeoutSeconds 3600 / onFailure PARK: hosted runs would wait in line,
 * a firing that waited an hour would be cancelled, and the first failed run would
 * park the pipeline until it is published again. Our trigger paces runs itself (one
 * source at a time with a local model, `per_poll` per check with a hosted one), so
 * the template keeps the behaviour from before enforcement: runs in parallel, no
 * deadline (0), and a failed run is logged (NOTIFY), never parked.
 */
export const RUN_POLICY = Object.freeze({ concurrency: "PARALLEL", runTimeoutSeconds: 0, onFailure: "NOTIFY" });

/**
 * How often the pipeline's trigger checks the vault's queue, in seconds; the runtime's default is 60.
 * Its supervisor wakes every 15 s and polls what is due, so 15 itself lands a hair after a wake-up and
 * waits for the next: checks came every 30 s. 10 is due by every wake-up, so the queue is checked every
 * 15 s and a source queued in the vault starts within about 15 s. The runtime lifts it out of the
 * trigger's config before the piece sees it; Workflow Studio shows it as the trigger's interval.
 */
export const TRIGGER_POLL_SECONDS = 10;

/** Every concrete value the template must not carry, read from the documents themselves. */
export function deriveIds(docs) {
  const by = (ops, type) => ops.filter((o) => o.type === type && !o.error).map((o) => o.input);
  const triggers = by(docs.workflow, "SET_TRIGGER");
  const trigger = triggers.at(-1) ?? {};
  const config = by(docs.connection, "SET_CONFIG").at(-1)?.config ?? {};
  const secretRefs = {};
  for (const ref of by(docs.connection, "SET_SECRET_REF")) if (ref?.name && ref?.ref) secretRefs[ref.name] = ref.ref;
  return {
    driveId: trigger.config?.drive ?? by(docs.workflow, "ADD_STEP").at(0)?.config?.drive,
    connectionId: trigger.connectionId ?? by(docs.workflow, "ADD_STEP").at(0)?.connectionId,
    switchboardOrigin: config.base_url,
    secretRefs,
    model: config.llm_default_model ?? by(docs.workflow, "ADD_STEP").at(0)?.config?.model,
    pieceVersion: trigger.pieceVersion ?? by(docs.workflow, "ADD_STEP").at(0)?.pieceVersion,
  };
}

function substitute(value, pairs) {
  let text = JSON.stringify(value);
  for (const [concrete, placeholder] of pairs) text = text.split(concrete).join(placeholder);
  return JSON.parse(text);
}

function clean(ops, pairs) {
  return ops.filter((o) => !o.error && !HISTORY.has(o.type)).map((o) => ({ type: o.type, input: substitute(o.input, pairs) }));
}

/**
 * @param docs { workflow: Op[], connection: Op[] } — `Op = { type, input, error? }`, in operation order
 * @param ids  defaults to deriveIds(docs); pass overrides when exporting from an unusual pair
 */
export function templatize(docs, ids = deriveIds(docs)) {
  const pairs = [
    [ids.switchboardOrigin, "{{SWITCHBOARD_ORIGIN}}"],
    [ids.driveId, "{{DRIVE_ID}}"],
    [ids.connectionId, "{{CONNECTION_ID}}"],
    [ids.secretRefs?.token, "{{TOKEN_SECRET_REF}}"],
    [ids.secretRefs?.llm_api_key, "{{LLM_SECRET_REF}}"],
    [ids.model, "{{LLM_MODEL}}"],
    [ids.pieceVersion, "{{PIECE_VERSION}}"],
  ]
    .filter(([concrete]) => typeof concrete === "string" && concrete.length > 0)
    // Longest first, so an origin containing a port is replaced before any shorter id could match inside it.
    .sort((a, b) => b[0].length - a[0].length);

  const connection = clean(docs.connection, pairs).map((o) => {
    if (o.type === "SET_CONNECTION_NAME") return { type: o.type, input: { ...o.input, name: "{{CONNECTION_NAME}}" } };
    if (o.type === "SET_CONFIG") return { type: o.type, input: { ...o.input, config: { ...o.input.config, llm_base_url: "{{LLM_BASE_URL}}" } } };
    return o;
  });

  let status;
  const workflow = clean(docs.workflow, pairs)
    .filter((o) => {
      if (o.type === "SET_POLICY") return false; // the template's policy is RUN_POLICY, placed below
      if (o.type !== "SET_WORKFLOW_STATUS") return true;
      status = o.input; // the toggles collapse to the final one, placed after everything else
      return false;
    })
    .map((o) => {
      if (o.type === "SET_WORKFLOW_NAME") return { type: o.type, input: { ...o.input, name: "{{WORKFLOW_NAME}}" } };
      if (o.type === "PUBLISH_WORKFLOW") return { type: o.type, input: { ...o.input, publishedAt: "{{NOW}}" } };
      if (o.type === "SET_TRIGGER") return { type: o.type, input: { ...o.input, config: { ...o.input.config, pollEverySeconds: TRIGGER_POLL_SECONDS } } };
      return o;
    });
  // The runtime reads the policy from the published snapshot, so it goes before the first publish.
  const firstPublish = workflow.findIndex((o) => o.type === "PUBLISH_WORKFLOW");
  workflow.splice(firstPublish === -1 ? workflow.length : firstPublish, 0, { type: "SET_POLICY", input: { ...RUN_POLICY } });
  if (status) workflow.push({ type: "SET_WORKFLOW_STATUS", input: status });

  const template = {
    version: 1,
    exportedAt: new Date().toISOString(),
    placeholders: [],
    connection: { documentType: "powerhouse/connection", operations: connection },
    workflow: { documentType: "powerhouse/workflow", operations: workflow },
  };
  // Only our placeholders ({{UPPER_CASE}}); the runtime's own expressions ({{trigger.payload.x}}) are lower-case paths.
  template.placeholders = [...new Set(JSON.stringify(template).match(/\{\{[A-Z_]+\}\}/g) ?? [])].sort();
  return template;
}

/** Our placeholders only; the runtime's own expressions (`{{trigger.payload.x}}`) are lower-case paths. */
const PLACEHOLDER = /\{\{([A-Z_]+)\}\}/g;

/**
 * Replace each placeholder inside every string of `value` with `values[NAME]`,
 * walking the value instead of round-tripping it through JSON text, so a value
 * that holds a quote or a backslash cannot break the result.
 *
 * @param {unknown} value
 * @param {Record<string, string>} values
 * @returns {unknown}
 */
function fill(value, values) {
  if (typeof value === "string") {
    return value.replace(PLACEHOLDER, (whole, /** @type {string} */ name) => values[name] ?? whole);
  }
  if (Array.isArray(value)) return value.map((item) => fill(item, values));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, values)]));
  }
  return value;
}

/**
 * A template's operations with its placeholders filled: the reverse of `templatize`.
 *
 * `values` maps each placeholder's name, without braces, to its value. A secret
 * that has no value drops its `SET_SECRET_REF`, so the connection asks for it in
 * Workflow Studio instead of holding a reference to nothing. `enable: false` drops
 * the final `SET_WORKFLOW_STATUS`: the workflow is published but stays off.
 *
 * @param {{ connection: { operations: Array<{ type: string, input: unknown }> }, workflow: { operations: Array<{ type: string, input: unknown }> } }} template
 * @param {Record<string, string>} values
 * @param {{ enable?: boolean }} [options]
 * @returns {{ connection: Array<{ type: string, input: unknown }>, workflow: Array<{ type: string, input: unknown }> }}
 * @throws {Error} naming every placeholder the remaining operations use without a value
 */
export function instantiate(template, values, options = {}) {
  const enable = options.enable ?? true;
  const given = (/** @type {string} */ name) => typeof values[name] === "string" && values[name] !== "";
  const refName = (/** @type {{ type: string, input: unknown }} */ o) => {
    const ref = /** @type {{ ref?: unknown }} */ (o.input)?.ref;
    const match = typeof ref === "string" ? /^\{\{([A-Z_]+)\}\}$/.exec(ref) : null;
    return match ? match[1] : undefined;
  };

  const connection = template.connection.operations.filter((o) => {
    if (o.type !== "SET_SECRET_REF") return true;
    const name = refName(o);
    return name === undefined || given(name);
  });
  let workflow = template.workflow.operations;
  if (!enable) {
    const last = workflow.map((o) => o.type).lastIndexOf("SET_WORKFLOW_STATUS");
    if (last !== -1) workflow = workflow.filter((_, index) => index !== last);
  }

  const filled = {
    connection: connection.map((o) => ({ type: o.type, input: fill(o.input, values) })),
    workflow: workflow.map((o) => ({ type: o.type, input: fill(o.input, values) })),
  };
  const missing = [...new Set([...JSON.stringify(filled).matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
  if (missing.length > 0) throw new Error(`No value for ${missing.map((name) => `{{${name}}}`).join(", ")}`);
  return filled;
}
