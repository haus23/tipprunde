import optimizeLocales from "@react-aria/optimize-locales-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // The SSR build starts from the custom server's request handling, which in
  // turn imports the app's server build — one module graph, one bundle in
  // dist/server/index.js. See server.js. React Router 8 takes the input from
  // the ssr environment; a top-level `build.rollupOptions.input`, as older
  // custom-server templates have it, is silently overridden.
  environments: { ssr: { build: { rollupOptions: { input: "./app/handler.server.ts" } } } },
  plugins: [
    reactRouter(),
    tailwindcss(),
    // React Aria ships translations for 34 locales; the app is German-only
    // (`I18nProvider locale="de-DE"`), so the rest are dead weight in the
    // client bundle. Client-only by design — the plugin skips SSR.
    { ...optimizeLocales.vite({ locales: ["de-DE"] }), enforce: "pre" },
  ],
});
