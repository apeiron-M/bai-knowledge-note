import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite";
import { expect, it } from "vitest";

/**
 * People read what we couldn't do and what they can do now, never how the
 * software is built. This looks through every text of the interface for words
 * like "Switchboard" or "HTTP". Above the line are this app's own settings; what
 * is below it is the same in every workOS app.
 */

/** Where the interface's texts are, from the repo's root */
const ROOTS = ["editors"];
/** Pages for developers, where people need these words to do their work */
const FOR_DEVELOPERS: Record<string, string> = {
  "editors/knowledge-vault/lib/chat/system-prompt.ts": "only the AI reads it",
  "editors/knowledge-vault/lib/chat/vault-tool-schemas.ts":
    "only the AI reads it",
  "editors/knowledge-vault/lib/chat/vault-tools.ts": "only the AI reads it",
  "editors/knowledge-vault/lib/chat/web.ts": "only the AI reads it",
};
/** Single texts that are right as they are, and why */
const FINE: Record<string, string> = {
  "OpenRouter API key": "the name of what a person pastes to use their own AI",
  "Paste an OpenRouter API key": "connecting one's own AI",
  "Add API key": "connecting one's own AI",
  "API key": "connecting one's own AI",
  "Base URL of an OpenAI-compatible API": "connecting one's own AI",
  "Settings › Diagnostics shows the two things an agent needs: the Switchboard CLI command for this vault and the MCP address.":
    "setting up an agent on the command line",
  "Point the Switchboard CLI at this vault:":
    "setting up an agent on the command line",
  "switchboard init --url … --name": "a command to copy",
  "operations fetch failed: HTTP …": "a cause, only in the console",
  "reactor responded HTTP …": "a cause, only in the console",
  'switchboardOrigin must be an origin without a path, got "…"':
    "a mistake in the host's code, only in the console",
  "GraphQL response carried no data": "a cause, only in the console",
  "HTTP … fetching drive tree": "a cause, only in the console",
  "Folder not read: HTTP …": "a cause, only in the console",
  "The Switchboard client has no …": "a cause, only in the console",
  "HTTP … from the knowledge graph": "a cause, only in the console",
  "Internal server error": "what an AI service may answer; never shown",
  "The server answered with an error page: … (HTTP …)":
    "a cause, only in the console",
};

// ---------------------------------------------------------------------------

const TECHNICAL =
  /switchboard|\breactor\b|graph ?ql|\bhttp\b(?!s?:)|sub-?graph|web ?socket|back-?end\b|\bapi\b|status code|(the|internal) server (answer|respond|return|is|isn|did|does|can|could|stop)|server error|\bprocessors?\b|document model|stack trace|\bpayload\b/i;
/** Calls whose texts only developers see */
const UNSEEN =
  /^(console\.\w+|\w*[lL]og(ger)?(\.\w+)?|import|require|describe|it)$/;

type Node = { type: string; start: number; [key: string]: unknown };

function textsOf(file: string): { text: string; start: number }[] {
  const code = readFileSync(file, "utf8");
  const found: { text: string; start: number }[] = [];
  const add = (text: unknown, start: number, inJsx = false) => {
    // An id, a class or an address isn't a text; a sentence has a space
    if (typeof text === "string" && (inJsx || /\w\s+\w/.test(text)))
      found.push({ text: text.replace(/\s+/g, " ").trim(), start });
  };
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof (node as Node).type !== "string") return;
    const it = node as Node;
    if (
      /^(Import|Export(All|Named)Declaration$|TS(Type|Interface|Literal))/.test(
        it.type,
      )
    ) {
      if (it.type !== "ExportNamedDeclaration") return;
      return walk(it.declaration);
    }
    if (it.type === "CallExpression") {
      const callee = it.callee as Node;
      if (UNSEEN.test(code.slice(callee.start, callee.end as number))) return;
    }
    if (it.type === "TaggedTemplateExpression") return;
    if (it.type === "JSXText") add(it.value, it.start, true);
    if (it.type === "JSXAttribute") {
      const name = (it.name as { name?: unknown }).name;
      const value = it.value as Node | null;
      if (
        /^(title|label|placeholder|alt|hint|text|aria-label)$/.test(
          String(name),
        )
      )
        if (value?.type === "Literal") return add(value.value, it.start, true);
    }
    if (it.type === "Literal") add(it.value, it.start);
    if (it.type === "TemplateLiteral")
      add(
        (it.quasis as { value: { cooked?: string } }[])
          .map((part) => part.value.cooked ?? "")
          .join("…"),
        it.start,
      );
    for (const [key, value] of Object.entries(it))
      if (key !== "type" && typeof value === "object") walk(value);
  };
  walk(parseSync(file, code).program);
  return found.map(({ text, start }) => ({
    text,
    start: code.slice(0, start).split("\n").length,
  }));
}

const files = ROOTS.flatMap((root) =>
  readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !/\.(test|spec|stories|d)\.tsx?$|(^|\/)(gen|dev|node_modules|__tests__)\//.test(
          file,
        ),
    )
    .map((file) => join(root, file)),
);

it("speaks to people in their own words", () => {
  expect(files.length).toBeGreaterThan(0);
  const wrong = files
    .filter((file) => !FOR_DEVELOPERS[file])
    .flatMap((file) =>
      textsOf(file)
        .filter(({ text }) => TECHNICAL.test(text) && !FINE[text])
        .map(({ text, start }) => `${file}:${start} ${text.slice(0, 160)}`),
    );
  expect(wrong, "say what we couldn't do, not how the software works").toEqual(
    [],
  );
});
