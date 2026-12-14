import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * Unmount between tests.
 *
 * React Testing Library ships automatic cleanup, but it only registers itself
 * when a global `afterEach` exists — that is, under Vitest's `globals: true`.
 * This suite imports `test` and `expect` explicitly instead, so without this
 * file every `render()` stays in the document and the next test in the same file
 * queries a DOM holding both. It surfaces as "found multiple elements", which
 * reads like a component bug rather than a leak between tests.
 *
 * Registering it here rather than enabling `globals` keeps the explicit imports
 * and fixes the leak for every component test at once.
 */
afterEach(cleanup);
