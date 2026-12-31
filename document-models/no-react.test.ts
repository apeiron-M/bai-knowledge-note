/**
 * Connect can run the document models in a background worker, where React
 * can't be loaded: one React import below document-models/index.ts and Connect
 * can't use the whole package there. React hooks live in v<n>/hooks/, which
 * only editors import.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const IMPORT = /(?:^|\n)(?:import|export)\s[^;]*?from\s+"([^"]+)"/g;

function importsBelow(entry: string): Map<string, string[]> {
  const outside = new Map<string, string[]>();
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [statement, name] of readFileSync(file, "utf8").matchAll(
      IMPORT,
    )) {
      if (/^\s*(import|export) type\s/.test(statement)) continue;
      if (!name.startsWith(".")) {
        outside.set(name, [
          ...(outside.get(name) ?? []),
          path.relative(".", file),
        ]);
        continue;
      }
      const base = path.join(path.dirname(file), name.replace(/\.js$/, ""));
      const next = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) =>
        existsSync(f),
      );
      if (next) visit(next);
    }
  };
  visit(path.resolve(entry));
  expect(seen.size).toBeGreaterThan(20);
  return outside;
}

it("the document models load without React", () => {
  const names = [...importsBelow("document-models/index.ts")].filter(([name]) =>
    /^(react|react-dom)(\/|$)|reactor-browser|design-system|document-engineering/.test(
      name,
    ),
  );
  expect(names).toEqual([]);
});
