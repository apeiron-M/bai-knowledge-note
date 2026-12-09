/**
 * The types of the convert subgraph, as `ph` descriptors.
 */
import { ph } from "document-model";

export const ConvertHealth = ph.object("ConvertHealth", {
  description:
    "Whether a conversion backend is configured, and what it can do.",
  fields: {
    ok: ph.Boolean({
      required: true,
      description: "True when a backend answered.",
    }),
    backend: ph.String({
      description:
        'Identifies the engine, e.g. "docling.rs". Null when nothing answered.',
    }),
    ready: ph.Boolean({
      required: true,
      description:
        "True when the backend can convert PDFs — i.e. its models are present.",
    }),
    missing: ph.list(ph.String({ required: true }), {
      required: true,
      description:
        "The assets a not-ready backend is missing, as it reports them.",
    }),
    formats: ph.list(ph.String({ required: true }), {
      required: true,
      description: "The format ids this backend reads (docling-rs serves 29).",
    }),
    configured: ph.Boolean({
      required: true,
      description:
        "False when CONVERT_SERVICE_URL is unset. Distinct from ok: a vault with no\nconversion service is a working vault, so this is a state, not a failure.",
    }),
  },
});

export const ConvertQueries = ph.object("ConvertQueries", { fields: {} });
