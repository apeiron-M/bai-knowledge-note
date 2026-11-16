import { defineConfig } from "vitest/config";

export default defineConfig({
  // The tsconfig's paths, e.g. document-models/*, which tests import.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    coverage: {
      provider: "v8",
      include: [
        "document-models/**/src/reducers/**",
        "document-models/**/v*/modules/**",
        "document-models/**/src/tree-utils.ts",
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
