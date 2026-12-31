/**
 * What a person reads when the vault can't do something. `plainError` is the
 * same in every workOS app; this first reads what only the vault's failures
 * carry: a GraphQL client's dump (`GraphQL Error (Code: 401): {"response":…}`),
 * the codes of the vault's own routes, and its document models' refusals.
 */
import { plainError } from "./plain-error.js";

const DUMP = ': {"response":';
const DUMP_CODE = /GraphQL Error \(Code: (\d{3})\)/;

/** Failures the vault knows by name: a route's code, or the text of a refusal */
const KNOWN: [RegExp, string][] = [
  [
    /credentials? no longer valid/i,
    "We couldn't confirm your sign-in. Try again in a moment. If it keeps happening, sign in again.",
  ],
  [
    /^CONVERT_NOT_CONFIGURED$/,
    "Reading files isn't set up here yet. Ask whoever looks after your workspace.",
  ],
  [
    /^CONVERT_UNAVAILABLE$/,
    "We can't read files right now. Please try again in a moment.",
  ],
  [/^CONVERT_CANCELLED$/, "Reading this file was stopped before the end."],
  [/tension is not open/i, "This contradiction is already closed."],
  [/link with this OID already exists/i, "This link is already there."],
  [/child MOC is already linked/i, "This topic is already linked."],
  [/cannot depend on itself/i, "A goal can't depend on itself."],
  [/BLOCKED requires/i, "Say what blocks it first."],
  [/budget must be zero or positive/i, "The budget can't be below zero."],
  [
    /cannot approve their own note/i,
    "You can't approve your own note. Ask somebody else to approve it.",
  ],
];

type Read = { status?: number; code?: string; message: string };

const textOf = (value: unknown): string =>
  typeof value === "string"
    ? value
    : typeof (value as { message?: unknown } | null)?.message === "string"
      ? (value as { message: string }).message
      : "";

/** The answer inside a GraphQL client's dump, or the failure as it is */
function read(error: unknown): Read {
  const text = textOf(error);
  const own = (error ?? {}) as { status?: unknown; code?: unknown };
  const out: Read = {
    message: text,
    ...(typeof own.status === "number" ? { status: own.status } : {}),
    ...(typeof own.code === "string" ? { code: own.code } : {}),
  };
  const at = text.indexOf(DUMP);
  const status = DUMP_CODE.exec(text)?.[1];
  if (at < 0 && !status) return out;
  if (status) out.status = Number(status);
  out.message = status ? `Status ${status}` : text.slice(0, at);
  try {
    const { response } = JSON.parse(text.slice(at + 2)) as {
      response?: {
        status?: number;
        error?: unknown;
        body?: string;
        errors?: unknown[];
      };
    };
    let said = textOf(response?.errors?.[0]) || textOf(response?.error);
    if (!said && response?.body)
      said = textOf((JSON.parse(response.body) as { error?: unknown }).error);
    if (said) out.message = said;
  } catch {
    // A body that isn't JSON says nothing useful
  }
  return out;
}

/** `vaultError(error, "save your note")`: one or two sentences for the page; the cause goes to the console */
export function vaultError(error: unknown, what?: string): string {
  const failure = read(error);
  const known = KNOWN.find(
    ([is]) => is.test(failure.message) || is.test(failure.code ?? ""),
  );
  if (known) {
    console.error(`Couldn't ${what ?? "complete your request"}:`, error);
    return known[1];
  }
  return plainError(
    failure.message === textOf(error) ? error : { ...failure, cause: error },
    what,
  );
}
