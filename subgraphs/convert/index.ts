import { connectConversionService } from "./lib/probe.js";
import type { ConvertRouteDeps } from "./lib/deps.js";
import { bindRuntimeDeps } from "./lib/runtime.js";
import { createHttpConversionService } from "./lib/service.js";
import { maxUploadBytes } from "./routes/convert.js";
import { convertHealth, registerConvertRoutes } from "./resolvers.js";
import {
  Subgraph,
  type SchemaBuilder,
  type SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import { ph } from "document-model";
import { ConvertHealth, ConvertQueries } from "./schema.js";

/** Assumed when CONVERT_SERVICE_LOCAL is set and no explicit URL is given. */
const DEFAULT_SERVICE_URL = "http://127.0.0.1:5011";

/**
 * The conversion proxy.
 *
 * It holds **no** vault vocabulary and creates nothing: it converts bytes into
 * markdown and docling chunks, and derives the *sections* those chunks would
 * become. Deciding what a source is stays above this boundary.
 *
 * Why the engine is a separate process rather than a dependency here: the
 * binding keeps hundreds of megabytes of ONNX models resident once it has read
 * a PDF, the Switchboard should not carry that, and `docling.rs` publishes no
 * musl build while the deployment image is alpine. This subgraph talks to it
 * over HTTP, so the engine is replaceable without touching vault code.
 */
export class ConvertSubgraph extends Subgraph {
  static override readonly subgraphName = "convert";
  additionalContextFields = {};

  /**
   * Read by the resolvers and handed to the routes. Empty when no service is
   * configured, which is a supported state, not an error.
   */
  routeDeps: ConvertRouteDeps = {};

  /**
   * The one place configuration is read.
   *
   * `onSetup` rather than a handler, because the client is long-lived — it
   * holds the base URL, key and timeout — and building one per request would
   * re-read the environment on every conversion.
   *
   * `CONVERT_SERVICE_URL` unset ⇒ `{}`: `GET convert/health` reports
   * `configured: false` and `POST convert` answers 503. A vault that has not
   * been pointed at a service still works; only this capability is absent.
   */
  async onSetup(): Promise<void> {
    const configuredUrl = process.env.CONVERT_SERVICE_URL?.trim();
    const apiKey = process.env.CONVERT_SERVICE_API_KEY?.trim();
    // `CONVERT_SERVICE_AUTOSTART` is the historical spelling. It no longer
    // starts anything — the engine is its own image now — but it still means
    // "assume the service is on localhost", so honouring it keeps existing
    // development environments working rather than silently going dark.
    const useLocalDefault =
      isEnabled(process.env.CONVERT_SERVICE_LOCAL) ||
      isEnabled(process.env.CONVERT_SERVICE_AUTOSTART);
    const url =
      configuredUrl ?? (useLocalDefault ? DEFAULT_SERVICE_URL : undefined);

    // One deps object for the life of the process: the routes captured it at
    // their once-per-scope registration (resolvers.ts), the resolvers read it,
    // and the runtime setter (lib/runtime.ts) swaps its service. So a reload
    // configures in place — bindRuntimeDeps returns the live object — instead
    // of assigning a fresh one the routes would never see.
    const deps: ConvertRouteDeps = { maxUploadBytes: maxUploadBytes() };
    if (url) {
      if (apiKey) {
        // An authenticated service is a managed one: it is somebody's deployment,
        // so probing it at boot to print a warning earns nothing.
        deps.service = createHttpConversionService({ baseUrl: url, apiKey });
      } else {
        const { service } = await connectConversionService({
          url,
          log: console.log,
        });
        deps.service = service;
      }
      deps.source = "env";
    }
    this.routeDeps = bindRuntimeDeps(deps);
    registerConvertRoutes(this.http, this.routeDeps);
  }

  static override getSchema(
    schema: SchemaBuilder<ConvertSubgraph>,
  ): readonly SubgraphSchemaEntry<ConvertSubgraph>[] {
    return [
      schema.query("convert", {
        type: ph.ref(ConvertQueries, { required: true }),
        // A namespace field: it returns an object so its children resolve.
        resolve: () => ({}),
      }),
      schema.field(ConvertQueries, "health", {
        description:
          "Readiness of the conversion backend behind this subgraph.",
        type: ph.ref(ConvertHealth, { required: true }),
        resolve: ({ subgraph }) => convertHealth(subgraph.routeDeps),
      }),
    ];
  }
}

export {
  CONVERT_REGISTRY,
  type ConvertRegistry,
  getConversionServiceUrl,
  resetConversionRuntime,
  setConversionServiceUrl,
} from "./lib/runtime.js";

/** `true`/`1`/`yes` enable a flag; anything else (including unset) leaves it off. */
function isEnabled(value: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test((value ?? "").trim());
}
