import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "stratseo-cloudflare",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-29",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: "d97f4150-f894-41d9-bc80-621d8866d955", name: "stratseo-data-preview" }),
      AUTH_SECRET: bindings.secret(),
    },
  }),
});
