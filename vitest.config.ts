import { defineConfig } from "vitest/config";

export default defineConfig({
  // The tsconfig's paths, e.g. document-models/*, which tests import.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    // Worker threads start faster than the default child processes: the suite
    // ran in 20.5 s instead of 25.0 s (2026-12-09, 346 files).
    pool: "threads",
    // Most test files load these two packages, file by file: reactor-browser
    // through every document model's index (0.3 s), the design system's Connect
    // bundle through the components (0.8 s). Bundled once, they load faster:
    // 17.9 s for the suite instead of 21.3 s.
    deps: {
      optimizer: {
        ssr: {
          enabled: true,
          include: [
            "@powerhousedao/reactor-browser",
            "@powerhousedao/design-system",
          ],
        },
      },
    },
    coverage: {
      provider: "v8",
      include: [
        "document-models/**/src/reducers/**",
        "document-models/**/v*/modules/**",
        "document-models/**/v*/reducers/**",
        "document-models/**/v*/tree-utils.ts",
        "subgraphs/convert/lib/**",
        "subgraphs/http/lib/**",
        "pieces/**/lib/**",
      ],
      exclude: [
        "**/*.test.ts",
        "subgraphs/http/lib/deps.ts",
        "subgraphs/http/lib/lint/types.ts",
      ],
      thresholds: {
        lines: 95,
        branches: 95,
        functions: 95,
        statements: 95,
      },
    },
  },
});
