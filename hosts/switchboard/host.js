// @ts-check
import config from "../../powerhouse.config.json" with { type: "json" };

/** @satisfies {PHHost} */
export default {
  name: "knowledge-note-switchboard",

  runner: {
    module: "@powerhousedao/ph-cli/runners/switchboard",
    port: config.reactor?.port ?? 4001, // referenced — single value store

    // THE COMPOSITION — the switchboard defaults, each line removable (a
    // curated API deletes what it does not serve). Presence is activation.
    plugins: [
      "@powerhousedao/switchboard/plugins/mcp",
      "@powerhousedao/switchboard/plugins/attachments",
      "@powerhousedao/switchboard/plugins/privacy",
      {
        module: "@powerhousedao/switchboard/plugins/workflows",
        config: {
          drive: {
            name: "Vault workflows",
            // Source SVG: workflows-icon.svg
            icon: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20512%20512%22%20id%3D%22vault-workflows-icon%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22bg%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%22512%22%20y2%3D%22512%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23282644%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2312131f%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22trigger%22%20x1%3D%2256%22%20y1%3D%22184%22%20x2%3D%22200%22%20y2%3D%22328%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23a78bfa%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%236366f1%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22topFlow%22%20x1%3D%22196%22%20y1%3D%22256%22%20x2%3D%22340%22%20y2%3D%22142%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23a78bfa%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2338bdf8%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20id%3D%22botFlow%22%20x1%3D%22196%22%20y1%3D%22256%22%20x2%3D%22340%22%20y2%3D%22370%22%20gradientUnits%3D%22userSpaceOnUse%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23818cf8%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2334d399%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22512%22%20height%3D%22512%22%20rx%3D%2268%22%20fill%3D%22url%28%23bg%29%22%2F%3E%3Cpath%20d%3D%22M188%20256%20C258%20256%20260%20142%20344%20142%22%20fill%3D%22none%22%20stroke%3D%22url%28%23topFlow%29%22%20stroke-width%3D%2228%22%20stroke-linecap%3D%22round%22%2F%3E%3Cpath%20d%3D%22M188%20256%20C258%20256%20260%20370%20344%20370%22%20fill%3D%22none%22%20stroke%3D%22url%28%23botFlow%29%22%20stroke-width%3D%2228%22%20stroke-linecap%3D%22round%22%2F%3E%3Crect%20x%3D%2256%22%20y%3D%22184%22%20width%3D%22144%22%20height%3D%22144%22%20rx%3D%2236%22%20fill%3D%22url%28%23trigger%29%22%2F%3E%3Cpath%20d%3D%22M139%20214%20L102%20263%20H131%20L119%20298%20L158%20249%20H129%20Z%22%20fill%3D%22%23ffffff%22%2F%3E%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22116%22%20height%3D%22116%22%20rx%3D%2232%22%20fill%3D%22%2338bdf8%22%2F%3E%3Crect%20x%3D%22336%22%20y%3D%22312%22%20width%3D%22116%22%20height%3D%22116%22%20rx%3D%2232%22%20fill%3D%22%2334d399%22%2F%3E%3C%2Fsvg%3E",
          },
        },
      },
    ],
  },

  // `auth` is read from powerhouse.config.json by the server itself.
  // `protocol` is SINGLE-SOURCED: this references the same connect.reactor
  // block of powerhouse.config.json that the connect host receives via its
  // config — one store for the replay/admission consensus, projected here
  // onto the server's REACTOR_* / CREATE_SIGNATURE_POLICY env. A pre-set env
  // var contradicting it fails boot by name.
  reactor: {
    protocol: config.connect?.reactor ?? {},
    // The drive this switchboard serves. The cli/desktop compounds read this
    // list and point Connect at it (as a remote client / remote drive), so
    // the drive is OWNED in exactly one place.
    drives: [
      {
        slug: "knowledge-vault",
        name: "Knowledge Vault",
        // A path from the project root; the host inlines it as a data URI
        // (limit 64 kB, so the 128 px variant, not vault-icon.png).
        icon: "vault-icon_128x128.png",
        preferredEditor: "knowledge-vault",
      },
    ],
  },
};
