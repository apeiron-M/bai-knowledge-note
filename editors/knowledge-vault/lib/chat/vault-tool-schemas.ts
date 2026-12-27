/**
 * Pure schema definitions and limits for the vault's read-only AI tools.
 *
 * Kept free of runtime imports so `index.ts` → `ai-tools.ts` can expose
 * Connect's `aiTools` descriptors on every Connect page without pulling
 * `vault-tools.ts` and its ~10,900 LOC of execution helpers into the entry
 * chunk; the executor is dynamically imported only when a tool is called.
 */
import type { ToolSchema } from "./completions-client.js";

/** Document models registered in `powerhouse.manifest.json`. */
export const DOCUMENT_TYPES = [
  "bai/source",
  "bai/knowledge-note",
  "bai/moc",
  "bai/tension",
  "bai/observation",
  "bai/research-claim",
  "bai/derivation",
  "bai/wbs",
  "powerhouse/scopeofwork",
  "bai/health-report",
  "bai/pipeline-queue",
  "bai/vault-config",
] as const;

export const LIMITS = {
  search: { default: 8, max: 20 },
  /**
   * Neighbours PER HIT: how many to read, and how many the model then sees.
   *
   * These differ on purpose. `contested` is only trustworthy if it is computed
   * over the whole neighbourhood, because per-hit lists inherit the GLOBAL
   * ranking: a note several hits point at weakly (RELATES_TO, x5 = 3.52)
   * outranks a note one hit CONTRADICTS (1.44), so a small cap silently drops
   * the contradiction and `contested` comes back empty. A "read this first"
   * signal that can be quietly wrong is worse than no signal.
   *
   * So: read `scan` per hit and detect over all of it, then show `show` rows.
   * The wider read costs no extra query — the server slices one neighbourhood
   * it has already loaded — and the trim keeps the model's context bounded.
   */
  searchRelated: { scan: 15, show: 12 },
  topics: { default: 40, max: 100 },
  byTopic: { default: 25, max: 50 },
  related: { default: 8, max: 20 },
  links: 15,
  documents: { default: 50, max: 100 },
  recent: { default: 10, max: 50 },
  /** How many rows carry who/what: one extra request each, run in parallel. */
  recentDetail: 12,
  history: { default: 10, max: 50 },
  /** what_changed: events per detail page (Addendum B1: at most 10). */
  changes: { default: 10, max: 10 },
  web: { default: 5, max: 10 },
  editors: { default: 10, max: 25 },
  activity: 5000,
  projects: 25,
  knowledgeRefTitles: 20,
  sources: { default: 50, max: 200 },
  /** Notes read_notes reads in one call. */
  readMany: 8,
  /** Search hits that come with their text, and how much of it. */
  searchBodies: 3,
  /** Search hits that name the source they were extracted from. */
  searchSources: 5,
  searchBodyChars: 3000,
  /** `scan`: how widely the words-anywhere fallback looks before filtering. */
  keyword: { default: 10, max: 30, scan: 100 },
  byStatus: { default: 25, max: 100 },
  contradictions: { default: 20, max: 50 },
  mapNotes: { default: 50, max: 200 },
  /** Maps read per vault, and per request when their links are fetched. */
  maps: 400,
  /** Above this many maps the hierarchy is listed without descriptions. */
  mapDescriptions: 40,
  mapsPerRequest: 100,
  documentWindow: 8000,
  metaString: 300,
  metaArray: 20,
} as const;

export const VAULT_TOOLS: ToolSchema[] = [
  {
    type: "function",
    function: {
      name: "search_vault",
      description:
        "Default entry point. Semantic search over the vault's knowledge notes, maps of content, tensions, observations, scopes of work and work breakdowns. Pass the user's question or a short phrase as-is. Returns three things: `hits`, ranked with a 0–1 similarity; `related`, the notes ONE link from those hits with the edge that reached each one (`via`, written from -> to) and `hitCount`, how many hits point at it — a high hitCount means several results agree it matters; and `contested`, any hit that another note CONTRADICTS or SUPERSEDES. READ `contested` FIRST: it means a hit is disputed or stale, so answering from that hit alone would be wrong, not merely thin — say the claim is disputed and cite both sides. `related` already gives you the graph around the answer, so you do NOT need linked_notes for the common case; reach for it only to see ALL edges of one specific note. The top three hits come with their text (`content`, each note sent once per answer), so you can answer from them directly; read_notes reads more at once. The top hits also name the source they were extracted from (`source`); read_document reads it when the question needs the original's detail. Use read_document on a hit whose status is SCOPE or WBS (a project or goal tree — its real state is in noteType). Does NOT search sources — use list_documents for those. ARCHIVED notes — claims the vault no longer holds as current — are excluded unless includeArchived is true; set it only when the user asks what the vault USED to say.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Natural-language question or key phrase.",
          },
          limit: {
            type: "integer",
            description: `Hits to return (default ${LIMITS.search.default}, max ${LIMITS.search.max}).`,
          },
          includeArchived: {
            type: "boolean",
            description:
              "Also return ARCHIVED notes (superseded or retired claims). Default false.",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "keyword_search",
      description:
        "Find documents containing an exact word or phrase — a name, figure, acronym or quoted term — in their title, description or body; case-insensitive. Call it beside search_vault, which ranks by meaning and can miss an exact name or number. When the phrase appears nowhere, its words are matched anywhere in a document (`match` says which). Not for sources: list_sources with query. Hits carry documentId, title, documentType, matchedIn and a snippet around the match; read_note for the whole note.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The word or phrase, as written.",
          },
          limit: {
            type: "integer",
            description: `Documents to return (default ${LIMITS.keyword.default}, max ${LIMITS.keyword.max}).`,
          },
          includeArchived: {
            type: "boolean",
            description: "Also search ARCHIVED notes.",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "notes_by_status",
      description:
        "Notes at one stage, newest edit first, with the count at every stage: DRAFT, IN_REVIEW (waiting for a person to check), CANONICAL (approved), ARCHIVED (retired). For 'what is waiting for my review', 'how many notes are approved' — never estimate these from search. Narrow with topic (exact name from list_topics) or since (ISO date).",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["DRAFT", "IN_REVIEW", "CANONICAL", "ARCHIVED"],
            description: "Default IN_REVIEW.",
          },
          topic: { type: "string" },
          since: {
            type: "string",
            description: "ISO 8601 date or date-time.",
          },
          limit: {
            type: "integer",
            description: `Notes to return (default ${LIMITS.byStatus.default}, max ${LIMITS.byStatus.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_contradictions",
      description:
        "Recorded disagreements between notes (bai/tension), opened when a note CONTRADICTS another: counts by status — OPEN (undecided, both claims stand), RESOLVED (one side was right), DISSOLVED (both hold, in different contexts) — and, for the status asked, both notes involved and the two claims. read_document on one for its analysis and resolution.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["OPEN", "RESOLVED", "DISSOLVED", "ALL"],
            description: "Default OPEN.",
          },
          limit: {
            type: "integer",
            description: `Contradictions to return (default ${LIMITS.contradictions.default}, max ${LIMITS.contradictions.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "topic_maps",
      description:
        "How the notes are organised by theme: the maps of content (bai/moc) — one HUB, DOMAIN maps for areas, TOPIC maps for clusters, each holding notes as CORE_IDEA. Not list_topics, which lists the tags on notes. Without map: the whole hierarchy, top first, each row with tier, depth, parentId and note counts, plus maps attached to nothing. With map (a documentId or title): where it sits, its child maps and the notes it holds.",
      parameters: {
        type: "object",
        properties: {
          map: {
            type: "string",
            description: "A documentId or title; omit for the hierarchy.",
          },
          limit: {
            type: "integer",
            description: `Notes to list when opening a map (default ${LIMITS.mapNotes.default}, max ${LIMITS.mapNotes.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_note",
      description:
        "Read one knowledge note or map of content in full: the whole body, topics, status, author. Use after search_vault to ground an answer in what the note actually says. Its source — the document it was extracted from — is its DERIVED_FROM link in linked_notes.",
      parameters: {
        type: "object",
        properties: {
          documentId: {
            type: "string",
            description: "The note's documentId from a previous result.",
          },
        },
        required: ["documentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_notes",
      description:
        "Read several knowledge notes or maps of content in full at once — whole bodies, topics, status, author — by documentId. Read the notes an answer rests on in one step rather than one read_note each.",
      parameters: {
        type: "object",
        properties: {
          documentIds: {
            type: "array",
            items: { type: "string" },
            description: `documentIds from earlier results, at most ${LIMITS.readMany}.`,
          },
        },
        required: ["documentIds"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_topics",
      description:
        "The vault's topic vocabulary, most-used first. Use to discover what areas exist before drilling in with notes_by_topic.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "integer",
            description: `Topics to return (default ${LIMITS.topics.default}, max ${LIMITS.topics.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "notes_by_topic",
      description:
        "All notes tagged with an exact topic name (case-sensitive; get names from list_topics). Use for 'what do we know about X' when X is a known topic.",
      parameters: {
        type: "object",
        properties: {
          includeArchived: {
            type: "boolean",
            description:
              "Also include ARCHIVED (retired) notes. Default false.",
          },
          topic: { type: "string", description: "Exact topic name." },
          limit: {
            type: "integer",
            description: `Notes to return (default ${LIMITS.byTopic.default}, max ${LIMITS.byTopic.max}).`,
          },
        },
        required: ["topic"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "related_notes",
      description:
        "Notes semantically closest to a given note (by embedding), whether or not they are linked. Use to widen a thread or find notes that say similar things.",
      parameters: {
        type: "object",
        properties: {
          includeArchived: {
            type: "boolean",
            description:
              "Also include ARCHIVED (retired) notes. Default false.",
          },
          documentId: { type: "string" },
          limit: {
            type: "integer",
            description: `Neighbours to return (default ${LIMITS.related.default}, max ${LIMITS.related.max}).`,
          },
        },
        required: ["documentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "linked_notes",
      description:
        "Explicit graph links of a note in both directions: what it links to (outgoing) and what links to it (incoming), each with the link type (RELATES_TO, BUILDS_ON, CONTRADICTS, SUPERSEDES, DERIVED_FROM, CORE_IDEA, CHILD_MOC) and, when the author recorded one, the `reason` the link exists and a `confidence` (grounded, established, speculative). Use to follow an argument, find contradictions, or see which map of content owns a note.",
      parameters: {
        type: "object",
        properties: { documentId: { type: "string" } },
        required: ["documentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "recent_changes",
      description:
        "What changed in the vault, newest first — one call answers who, what, when and where: each row carries the editor's ENS name and address, a phrase describing their last change, the time of it, and the document's title, type and documentId to cite. Covers every type (notes, maps of content, sources, scopes of work, work breakdowns, tensions, the health report, the queue). THE tool for 'what changed lately', 'what was last updated', 'what is new since <date>': never infer recency from the order of another list, and never answer it from an earlier turn. Optional documentType narrows to one kind; since (ISO date or date-time) bounds the window. Cite each row as [[documentId]]; document_history gives more of one document's history, read_note or read_document its contents.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "integer",
            description: `Documents to return (default ${LIMITS.recent.default}, max ${LIMITS.recent.max}).`,
          },
          since: {
            type: "string",
            description:
              "Only documents edited at or after this ISO 8601 date or date-time, e.g. 2026-09-01 or 2026-09-01T00:00:00Z.",
          },
          documentType: {
            type: "string",
            enum: [...DOCUMENT_TYPES],
            description:
              "Only documents of this type, e.g. bai/source for the newest source material.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "what_changed",
      description:
        "What changed in the vault, or in one part of it, over a period — THE tool for 'what changed in X since Y', 'what is new in <subject> this month', 'how did X work then and how does it work now'; never search for these. It returns the story: growth (live notes then → now, new areas and maps) and, per main area of the hub, its new claims, its changed claims (then → now, each side with the documentId of the note it reads from — cite then's for what the vault used to hold and now's for what it holds now — and why) and its retired claims; totals come as one line. With query or topic — and, with what room the story leaves, with areas or source — it also returns thenVsNow: the scope's claims as they stood at since (then) versus now (now), and those that held throughout (unchanged). Three ways to scope a subject: areas — the hub's areas you name by their exact titles (or ids) from a listAreas call, for a broad subject such as \"the stack\" or \"the business side\"; source — the notes derived from the sources whose title, provenance URL or folder path contains the text, for \"what changed in <a repo / document set / book / meeting series>\"; query — a specific term (\"the reactor\", \"attachments\"), which means the main areas about it, the areas holding most of its top note hits (or the one map below them holding most, for a narrow term), and only when its hits are spread thin, the top search hits and their linked notes. A query that names the vault or its hub (the main map) is answered for the whole vault, as a call without query. `scope` says what was covered, and names any area title it did not find. Per-document events come only with detail: true (ten a page; follow nextCursor). Dates are UTC: a date alone for since starts that day, for until covers it.",
      parameters: {
        type: "object",
        properties: {
          since: {
            type: "string",
            description:
              "Start of the period, ISO 8601 (e.g. 2026-09-01). Resolve 'since summer' and the like to a date yourself — a month or season without a year is its most recent past occurrence, by today's date in your instructions — and tell the person which one you used. Leave it out on a follow-up that names no period: the earlier question's period is reused (with none, the vault's start).",
          },
          until: {
            type: "string",
            description:
              "End of the period, ISO 8601 (a date alone covers the whole day). Default: now.",
          },
          moc: {
            type: "string",
            description:
              "A main area's id from story.areas or story.otherAreas of an earlier what_changed call (or any map's documentId), to drill into that map: its child maps, notes and their sources. Elsewhere (id null) is no map: to look into it use query; never pass \"null\".",
          },
          topic: {
            type: "string",
            description:
              "A topic name, to drill into the notes tagged with it.",
          },
          query: {
            type: "string",
            description:
              'A specific term in words ("the reactor", "attachments"): the scope is the main areas its notes concentrate in, else its top search hits and their linked notes. Not for a broad subject (use areas) or a repo or document set (use source); leave it out for the vault as a whole.',
          },
          areas: {
            type: "array",
            items: { type: "string" },
            description:
              'For a broad subject that is not the whole vault ("the stack", "the technical side", "the business side"): the areas it covers, by their exact titles as a listAreas call (or story.areas and story.otherAreas) lists them, or their ids. Make a call with listAreas: true first, pick the relevant areas by their titles, then call again with them. A title the vault does not have comes back in scope as not found — correct it from the list; never guess.',
          },
          listAreas: {
            type: "boolean",
            description:
              "true for the first step of a broad subject: only the titles of the areas that changed in the period, to choose areas from — no growth, counts or claims, so nothing here describes the subject. Then call again with areas set to the titles it covers, and answer from that call.",
          },
          source: {
            type: "string",
            description:
              'For "what changed in <a repo, document set, book or meeting series>": text the sources\' title, provenance URL or folder path contains ("powerhouse-inc/powerhouse", "/sources/handbook"), case-insensitive; the scope is those sources and the notes derived from them.',
          },
          cursor: {
            type: "string",
            description:
              "nextCursor from the previous what_changed call with the same arguments, for the next page of events (implies detail).",
          },
          detail: {
            type: "boolean",
            description:
              "true to get the per-document events (before → after per field, replacements and reasons, source refs) of a moc, topic or query scope, a page at a time. Leave it out for the overview — answer from the story first; ask for detail only when the person wants to go deeper.",
          },
          limit: {
            type: "integer",
            description: `Events per page when a scope is given (default ${LIMITS.changes.default}, max ${LIMITS.changes.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "document_history",
      description:
        "Who changed one document, when, and what they changed — the newest operations first, each with the editor's signing address, the app they used, and a phrase describing the change. Works for EVERY document type, indexed or not. Use after recent_changes to answer 'who made the last change', 'who wrote this', 'what was edited here'. It reports operations, not the document's content: read_note or read_document for what the document says now.",
      parameters: {
        type: "object",
        properties: {
          documentId: {
            type: "string",
            description:
              "The document's documentId, exactly as a previous result gave it.",
          },
          limit: {
            type: "integer",
            description: `Operations to return, newest first (default ${LIMITS.history.default}, max ${LIMITS.history.max}).`,
          },
        },
        required: ["documentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "vault_editors",
      description:
        "Who edits this vault, ranked by how many changes they made: each editor's ENS name where they have one, their signing address, the apps they edit through, how many documents they touched and when they were last active. THE tool for 'who works on this vault', 'who is the main author', 'who has been active lately'. Never count editors yourself from other results — this counts every recorded operation, and reports how many carry no signature at all.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "integer",
            description: `Editors to return (default ${LIMITS.editors.default}, max ${LIMITS.editors.max}).`,
          },
          since: {
            type: "string",
            description:
              "Only operations at or after this ISO 8601 date or date-time.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "vault_stats",
      description:
        "Size and shape of the vault: notes, maps, links, orphans, open tensions, density — and the sources, which no other count covers: how many, by status, kind (sourceType) and original file type, notes extracted from them, and the folders under /sources with their counts. For 'how big is this', 'how many sources', 'what kinds', 'what folders are in sources'.",
      parameters: {
        type: "object",
        properties: {
          sources: {
            type: "boolean",
            description:
              "Include the sources (default true). False skips reading them, for a faster answer about the notes alone.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_documents",
      description: `List documents of one type with their documentId and title — for the kinds the graph index does not cover: the health report, the pipeline queue, the vault config. For sources (bai/source) prefer list_sources, which knows their folders, status and kind; this still finds one by title. Pass nameContains to find a document by title. Every documentId returned is citable as [[documentId]]. Valid types: ${DOCUMENT_TYPES.join(", ")}.`,
      parameters: {
        type: "object",
        properties: {
          documentType: { type: "string", enum: [...DOCUMENT_TYPES] },
          nameContains: {
            type: "string",
            description: `Keep only documents whose title contains this text (case-insensitive). Scans the first ${LIMITS.documents.max} documents of the type; the result says how many were scanned.`,
          },
          limit: {
            type: "integer",
            description: `Documents to return (default ${LIMITS.documents.default}, max ${LIMITS.documents.max}).`,
          },
        },
        required: ["documentType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_sources",
      description:
        'Browse the sources — the long documents notes were extracted from — by folder, as the Sources view shows them: folders under /sources, usually one per topic and one per original file holding its parts. Without folder: the top-level folders and the sources in no folder. folder (a name, a path like "Reports/2026", or a folderId) opens one; recursive lists everything beneath it. Filter by status, sourceType, or query (words in a title, description, author, url or folder name; matching folders are returned too). Rows: documentId (cite it; read_document reads it), title, description, status, sourceType, fileType, claimCount, folder. Never cite a folderId.',
      parameters: {
        type: "object",
        properties: {
          folder: {
            type: "string",
            description: "Folder name, path or folderId; omit for /sources.",
          },
          recursive: {
            type: "boolean",
            description: "Every source beneath the folder, at any depth.",
          },
          status: {
            type: "string",
            enum: ["INBOX", "EXTRACTING", "EXTRACTED", "ARCHIVED"],
          },
          sourceType: {
            type: "string",
            enum: [
              "ARTICLE",
              "PAPER",
              "BOOK_CHAPTER",
              "TRANSCRIPT",
              "DOCUMENTATION",
              "CONVERSATION",
              "WEB_PAGE",
              "MANUAL_ENTRY",
            ],
          },
          query: {
            type: "string",
            description: "Words to look for.",
          },
          limit: {
            type: "integer",
            description: `Sources to return (default ${LIMITS.sources.default}, max ${LIMITS.sources.max}).`,
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_projects",
      description:
        "Every project in the vault. Projects are envelopes inside scope-of-work documents (powerhouse/scopeofwork). ONE ROW IS ONE PROJECT: `project` is its name, with `code`, `status`, `owner`, `envelopeId`, and `cite` — the anchored marker [[scopeId#envelopeId]] that cites this one project. `scope` is the document HOLDING it ({documentId, title}) — several projects share one scope, so the scope title is NOT the project name and must never be listed as a project in its own right. Each row also carries `progress` as {delivered, total, pct}. Report BOTH when you state progress — for example, 6 of 10 delivered and 74% of the work — because they measure different things: `delivered`/`total` counts deliverables that are finished (closed ones are excluded from both), while `pct` averages how far each open deliverable has got. A project can legitimately read 0 of 3 delivered at 39%, and a bare percentage hides that. It also carries budget (type, currency, stored budget, fixed target if any, Σ quoted lines), cited-knowledge count, and `wbs`, the work breakdown that delivers this project — use its `cite` to open that breakdown INSIDE the scope, which is what a reader asking about the work wants; `wbs.documentId` opens the standalone WBS editor instead. Cite exactly one project per row and never repeat a project under a second name. Start here for any question about projects, deliverables, goals or who is working on what; then read_document on scope.documentId for the full outline. Cite a project with its `cite` marker, or the scope as [[scope.documentId]] — the UUID, never a name.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["DRAFT", "TODO", "IN_PROGRESS", "FINISHED", "CANCELED"],
            description: "Only projects in this state.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_document",
      description:
        "Read any document by documentId. For a powerhouse/scopeofwork this returns the whole scope as one outline (text) plus structured data: status, every envelope (code, title, owner, set status and progress, budget type/currency, fixed or quote-derived budget, spend, references, cited knowledge with titles, linked WBS and its goal progress), every deliverable with status, owner, progress, quote (quantity × unit cost, margin), milestone and the WBS goal that delivers it, the deliverables no envelope funds, roadmaps and milestones (date, status, coordinators, budget, deliverables), and contributors. For a bai/wbs it returns the goal tree with block reasons, outcomes and notes. For everything else (notably bai/source) it returns metadata plus an 8,000-character window of the main text starting at offset; when hasMore is true, call again with nextOffset. A source's metadata includes extractedClaims — ids of notes derived from it — which you can read_note. The other direction is a note's DERIVED_FROM link, which linked_notes returns. Every result carries the documentId you cite it by.",
      parameters: {
        type: "object",
        properties: {
          documentId: { type: "string" },
          offset: {
            type: "integer",
            description: "Character offset into the main text (default 0).",
          },
        },
        required: ["documentId"],
      },
    },
  },
];
