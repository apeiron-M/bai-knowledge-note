<!-- powerhouse:begin — ph rewrites this block. Write project notes below the end marker. -->

# Powerhouse project

Before you write or change code, read the Powerhouse docs installed with this project, and follow them where other code or guidance in this repo differs. Start with `node_modules/@powerhousedao/ph-cli/dist/docs/README.md`, then read the pages it lists for your task.

Read that path directly with your file tool; searches skip `node_modules`. If the file isn't there, read the same path from the workspace root, or install dependencies.

<!-- powerhouse:end -->

## Project notes

- This project's own rules are in `CLAUDE.md`, in this folder: the toolchain,
  what the local Switchboard loads from source, the browser vault, the
  knowledge-graph subgraph, and how to version a document model. Read it as
  well, whichever agent you are.
- Use bun here. The Powerhouse docs write `npm run <script>` and `npx <cli>`;
  run `bun run <script>` and `bunx <cli>` instead. `bun.lock` is the only
  lockfile.
