import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Cleanup, Context } from "@opencode/plugin/promise/plugin";
import { type FakeEditor, makePluginHarness, makeRoot } from "../helpers.js";
import { isRecord, recordOf, stringOf } from "../values.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { magic0o755 } from "../magic-numbers.js";
import plugin from "../../src/index.js";
import type { RenderedResult } from "../../src/core/format.js";
import { runtimeRoots } from "../setup-runtime.js";

export type Harness = ReturnType<typeof makePluginHarness>;
export type Loaded = Harness & { root: string };
export type Tool = FakeEditor["tools"][number];
export type ToolResult = RenderedResult;
export type Started = Harness & { cleanup: Cleanup };

export interface TestCase {
  name: string;
  run: () => Promise<void>;
}

type SetupResult = Awaited<ReturnType<typeof plugin.setup>>;

/**
 * Checks whether a value exposes the plugin setup surface used by the tests.
 *
 * @param value - Value to inspect.
 * @returns True when the value is a plugin setup context.
 */
const isPluginSetupContext = function isPluginSetupContext(value: unknown): value is Context {
  return isRecord(value) && isRecord(value.location) && isRecord(value.options) && isRecord(value.permission) && isRecord(value.tool);
};

/**
 * Narrows the fake harness context to the plugin setup context type.
 *
 * @param value - Fake plugin context.
 * @returns The plugin setup context.
 */
export const setupContext = function setupContext(value: unknown): Context {
  if (!isPluginSetupContext(value)) {throw new TypeError("expected plugin setup context");}
  return value;
};

/**
 * Narrows a rendered tool response.
 *
 * @param value - Response returned by a registered tool.
 * @returns The rendered result.
 */
export const renderedOf = function renderedOf(value: unknown): ToolResult {
  const record: Record<string, unknown> = recordOf(value, "tool result");
  return {
    content: stringOf(record.content, "content"),
    metadata: recordOf(record.metadata, "metadata"),
  };
};

/**
 * Validates a plugin setup cleanup result.
 *
 * @param value - Await result of plugin setup.
 * @returns The cleanup callback.
 */
const toCleanup = function toCleanup(value: SetupResult): Cleanup {
  if (typeof value !== "function") {throw new TypeError("plugin setup returned no cleanup");}
  return value;
};

/**
 * Creates a temporary root and registers it for teardown.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The temporary root.
 */
export const trackedRoot = async function trackedRoot(prefix: string = "fs-plugin-test-"): Promise<string> {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  return root;
};

/**
 * Creates a harness for an existing root and starts the plugin.
 *
 * @param root - Sandbox root.
 * @param options - Plugin options.
 * @returns The harness and cleanup callback.
 */
export const start = async function start(root: string, options: DeepReadonly<Record<string, unknown>> = {}): Promise<Started> {
  const harness: Harness = makePluginHarness(root, options);
  const cleanup: Cleanup = toCleanup(await plugin.setup(setupContext(harness.context)));
  return { ...harness, cleanup };
};

/**
 * Sets up the plugin against a fresh sandbox and returns its harness.
 *
 * @param options - Plugin options.
 * @returns The harness and root.
 */
export const load = async function load(options: DeepReadonly<Record<string, unknown>> = {}): Promise<Loaded> {
  const root: string = await trackedRoot();
  const started: Started = await start(root, options);
  return {
    context: started.context,
    editor: started.editor,
    permissionRequests: started.permissionRequests,
    root,
  };
};

/**
 * Creates a real temporary command directory.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The directory path.
 */
export const makeCommandPath = async (prefix: string): Promise<string> => await fs.realpath(await trackedRoot(prefix));

/**
 * Writes an executable Node probe script into a command directory.
 *
 * @param dir - Command directory.
 * @param body - Script body.
 */
export const writeProbe = async function writeProbe(dir: string, body: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const file: string = path.join(dir, "fs-command-probe");
  await fs.writeFile(
    file,
    `#!${process.execPath}\n${body}\n`,
    { mode: magic0o755 },
  );
  await fs.chmod(file, magic0o755);
};
