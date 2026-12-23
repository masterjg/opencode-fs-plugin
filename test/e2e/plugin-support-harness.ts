import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Cleanup, Context } from '@opencode/plugin/promise/plugin';
import {
  type FakeEditor,
  makePluginHarness,
  makeRoot,
} from '../helpers.js';
import {
  isRecord,
  recordOf,
  stringOf,
} from '../values.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { magic0o755 } from '../magic-numbers.js';
import plugin from '../../src/index.js';
import type { RenderedResult } from '../../src/core/format.js';
import { runtimeRoots } from '../setup-runtime.js';

export type Harness = ReturnType<typeof makePluginHarness>;
export type Loaded = Harness & { root: string };
export type Tool = FakeEditor['tools'][number];
export type ToolResult = RenderedResult;
export type Started = Harness & { cleanup: Cleanup };

export interface TestCase {
  name: string;
  run: () => Promise<void>;
}

type SetupResult = Awaited<ReturnType<typeof plugin.setup>>;

/** Checks whether a value exposes the plugin setup surface used by the tests. */
const isPluginSetupContext = function isPluginSetupContext(value: unknown): value is Context {
  if (!isRecord(value)) {
    return false;
  }
  return isRecord(value.location)
    && isRecord(value.options)
    && isRecord(value.permission)
    && isRecord(value.tool);
};

/** Narrows the fake harness context to the plugin setup context type. */
export const setupContext = (value: unknown): Context => {
  if (!isPluginSetupContext(value)) {
    throw new TypeError('expected plugin setup context');
  }
  return value;
};

/** Narrows a rendered tool response. */
export const renderedOf = (value: unknown): ToolResult => {
  const record: Record<string, unknown> = recordOf(value, 'tool result');
  return {
    content: stringOf(record.content, 'content'),
    metadata: recordOf(record.metadata, 'metadata'),
  };
};

/** Creates a temporary root and registers it for teardown. */
export const trackedRoot = async (prefix: string = 'fs-plugin-test-'): Promise<string> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  return root;
};

/** Creates a harness for an existing root and starts the plugin. */
export const start = async (root: string, options: DeepReadonly<Record<string, unknown>> = {}): Promise<Started> => {
  const harness: Harness = makePluginHarness(root, options);
  const cleanup: SetupResult = await plugin.setup(setupContext(harness.context));
  if (typeof cleanup !== 'function') {
    throw new TypeError('plugin setup returned no cleanup');
  }
  return { ...harness, cleanup };
};

/** Sets up the plugin against a fresh sandbox and returns its harness. */
export const load = async (options: DeepReadonly<Record<string, unknown>> = {}): Promise<Loaded> => {
  const root: string = await trackedRoot();
  const started: Started = await start(root, options);
  return {
    context: started.context,
    editor: started.editor,
    permissionRequests: started.permissionRequests,
    root,
  };
};

/** Creates a real temporary command directory. */
export const makeCommandPath = async (prefix: string): Promise<string> => await fs.realpath(await trackedRoot(prefix));

/** Writes an executable Node probe script into a command directory. */
export const writeProbe = async (dir: string, body: string): Promise<void> => {
  await fs.mkdir(dir, { recursive: true });
  const file: string = path.join(dir, 'fs-command-probe');
  await fs.writeFile(
    file,
    `#!${process.execPath}\n${body}\n`,
    { mode: magic0o755 },
  );
  await fs.chmod(file, magic0o755);
};
