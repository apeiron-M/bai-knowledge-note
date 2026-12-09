import { describe, expect, it } from "vitest";
import { buildASTSchema } from "graphql";
import { knowledgeGraphDocument, RESOLVED_COORDINATES } from "./entries.js";
import { getResolvers } from "./resolvers.js";

/** The schema the subgraph's entries compile to: what both hosts serve. */
function build() {
  return buildASTSchema(knowledgeGraphDocument());
}

describe("knowledgeGraph schema", () => {
  it("builds, and serves the source timeline for a drive", () => {
    const built = build();
    const field = built.getQueryType()?.getFields().knowledgeGraphSourceTimeline;
    expect(String(field?.type)).toBe("KnowledgeGraphSourceTimeline!");
    expect(field?.args.map((a) => `${a.name}: ${String(a.type)}`)).toEqual(["driveId: ID!"]);
  });

  it("gives every node the time it entered the vault", () => {
    const node = build().getType("KnowledgeGraphNode") as { getFields(): Record<string, { type: unknown }> };
    expect(String(node.getFields().addedAt.type)).toBe("String");
    const topic = build().getType("KnowledgeGraphTimelineTopic") as { getFields(): Record<string, { type: unknown }> };
    expect(Object.keys(topic.getFields())).toEqual(["documentId", "title", "addedAt", "writtenAt", "additionId"]);
  });

  it("offers the source-history backfill as a mutation", () => {
    const field = build().getMutationType()?.getFields().knowledgeGraphBackfillSourceHistory;
    expect(String(field?.type)).toBe("SourceHistoryBackfill!");
    expect(field?.args.map((a) => `${a.name}: ${String(a.type)}`)).toEqual(["driveId: ID!", "all: Boolean"]);
    const result = build().getType("SourceHistoryBackfill") as { getFields(): Record<string, unknown> };
    expect(Object.keys(result.getFields())).toEqual(["sources", "documents", "inserted", "skipped", "errors"]);
  });

  it("serves the change digest to readers, with every scope argument", () => {
    const field = build().getQueryType()?.getFields().knowledgeGraphChanges;
    expect(String(field?.type)).toBe("KnowledgeGraphChangeDigest!");
    expect(field?.args.map((a) => `${a.name}: ${String(a.type)}`)).toEqual([
      "driveId: ID!",
      "since: String!",
      "until: String",
      "moc: String",
      "topic: String",
      "q: String",
      "areas: [String!]",
      "source: String",
      "documentIds: [String!]",
      "types: [String!]",
      "limit: Int",
      "cursor: String",
    ]);
    const digest = build().getType("KnowledgeGraphChangeDigest") as { getFields(): Record<string, unknown> };
    expect(Object.keys(digest.getFields())).toEqual(["window", "scope", "totals", "groups", "events", "nextCursor", "story", "thenVsNow"]);
  });

  it("types the knowledge story: growth, areas of claims and shifts, then vs now", () => {
    const fields = (name: string) => Object.keys((build().getType(name) as { getFields(): Record<string, unknown> }).getFields());
    expect(fields("KnowledgeGraphChangeStory")).toEqual(["growth", "areas"]);
    expect(fields("KnowledgeGraphChangeGrowth")).toEqual(["notesThen", "notesNow", "from", "notesAtStart", "newAreas", "newMaps"]);
    expect(fields("KnowledgeGraphChangeWindow")).toEqual(["since", "until", "vaultStart"]);
    expect(fields("KnowledgeGraphChangeArea")).toEqual(["id", "title", "notesThen", "notesNow", "notesAtStart", "newCount", "changedCount", "retiredCount", "mergedCount", "versions", "newClaims", "changedClaims", "retiredClaims"]);
    expect(fields("KnowledgeGraphChangeVersions")).toEqual(["first", "now"]);
    expect(fields("KnowledgeGraphChangeClaim")).toEqual(["documentId", "claim", "gist", "thenAt"]);
    expect(fields("KnowledgeGraphChangeShift")).toEqual(["documentId", "then", "now", "why", "replacedBy", "thenAt", "gistDiff"]);
    expect(fields("KnowledgeGraphChangeGistDiff")).toEqual(["then", "now"]);
    expect(fields("KnowledgeGraphChangeScope")).toEqual(["moc", "topic", "documentIds", "q", "types", "areas", "source", "resolved"]);
    expect(fields("KnowledgeGraphChangeResolvedScope")).toEqual(["kind", "id", "title", "query", "hits", "areas", "unknown", "match", "sources"]);
    expect(fields("KnowledgeGraphThenVsNow")).toEqual(["then", "now", "unchanged"]);
  });

  it("resolves every root field and computed field through the resolver map", () => {
    const map = getResolvers({} as never) as Record<string, Record<string, unknown>>;
    const inMap = Object.entries(map).flatMap(([type, fields]) => Object.keys(fields).map((field) => `${type}.${field}`));
    // Both ways: an entry without a function would throw when queried, and a
    // function without an entry would never be served.
    expect([...RESOLVED_COORDINATES].sort()).toEqual(inMap.sort());
    const built = build();
    const roots = [
      ...Object.keys(built.getQueryType()?.getFields() ?? {}).map((f) => `Query.${f}`),
      ...Object.keys(built.getMutationType()?.getFields() ?? {}).map((f) => `Mutation.${f}`),
    ];
    for (const root of roots) expect(RESOLVED_COORDINATES).toContain(root);
  });
});
