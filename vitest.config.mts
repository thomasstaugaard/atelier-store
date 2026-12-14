import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Vitest, per `node_modules/next/dist/docs/app/guides/testing/vitest.md`.
 *
 * `resolve.tsconfigPaths` resolves the `@/*` alias from tsconfig.json, so tests
 * import exactly what the application imports and no second alias map exists.
 * The guide still prescribes the `vite-tsconfig-paths` plugin; Vite 8 supports
 * this natively and prints a notice asking you to drop the plugin, so this uses
 * the built-in option and the plugin is not a dependency.
 *
 * jsdom, because the component tests render. The pure-function tests in
 * `src/lib/product.test.ts` do not need a DOM, but one environment for the whole
 * suite is simpler than per-file overrides at this size.
 *
 * Note the ceiling this sets: Vitest cannot render `async` Server Components, so
 * every page and `generateMetadata` in this project is out of reach here. Only
 * synchronous components — `ProductCard`, `ProductGallery` — are testable.
 *
 * `include` is narrowed to `src/`, so a future `e2e/` directory can hold a
 * different runner without this config trying to execute it.
 */
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Unmounts between tests. Required because this suite imports `test` and
    // `expect` explicitly rather than using `globals: true`, and React Testing
    // Library's automatic cleanup only registers when a global `afterEach`
    // exists. See the comment in that file.
    setupFiles: ["src/test/setup.ts"],
  },
});
