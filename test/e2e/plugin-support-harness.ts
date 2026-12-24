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
import { OCTAL_755 } from '../../src/core/numbers-base.js';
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

/** Builds a named test case. */
export const testCase = (name: string, run: () => Promise<void>): TestCase => ({ name, run });

type Options = Readonly<Record<string, unknown>>;

const isCleanup = function isCleanup(value: unknown): value is Cleanup {
  const valid: boolean = typeof value === 'function';
  return valid;
};

/** Requires a plugin setup cleanup function. */
export const requireCleanup = function requireCleanup(value: unknown): Cleanup {
  if (!isCleanup(value)) {
    throw new TypeError('plugin setup returned no cleanup', { cause: value });
  }
  return value;
};

const CONTEXT_KEYS: readonly string[] = 'location options permission tool'.split(' ');

/** Checks whether a value exposes the plugin setup surface used by the tests. */
const isPluginSetupContext = function isPluginSetupContext(value: unknown): value is Context {
  const valid: boolean = isRecord(value)
    && CONTEXT_KEYS.every((key: string): boolean => isRecord(value[key]));
  return valid;
};

/** Narrows the fake harness context to the plugin setup context type. */
export const setupContext = (value: unknown): Context => {
  if (isPluginSetupContext(value)) {
    return value;
  }
  throw new TypeError('expected plugin setup context', { cause: value });
};

/** Narrows a rendered tool response. */
export const renderedOf = (value: unknown): ToolResult => {
  const record: Record<string, unknown> = recordOf(value, 'tool result');
  const content: string = stringOf(record.content, 'content');
  const metadata: Record<string, unknown> = recordOf(record.metadata, 'metadata');
  return { content, metadata };
};

/** Creates a temporary root and registers it for teardown. */
export const trackedRoot = async (prefix: string = 'fs-plugin-test-'): Promise<string> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  return root;
};

type Starter = (root: string, options?: Options) => Promise<Started>;

/** Creates a harness for an existing root and starts the plugin. */
export const start: Starter = async (root, options = {}): Promise<Started> => {
  const harness: Harness = makePluginHarness(root, options);
  const cleanup: Cleanup = requireCleanup(await plugin.setup(setupContext(harness.context)));
  return { ...harness, cleanup };
};

type RunBody = (visitor: DeepReadonly<Started['editor']>) => Promise<void>;
type WithStarted<T = Promise<void>> = (
  root: string,
  options: Options,
  body: RunBody,
) => T;

/** Starts the plugin for one root, runs a body and always cleans up. */
export const withStarted: WithStarted = async function withStarted(
  root,
  options,
  body,
): Promise<void> {
  const { editor, cleanup }: Started = await start(root, options);
  try {
    await body(editor);
  } finally {
    await Promise.resolve(cleanup());
  }
};

/** Sets up the plugin against a fresh sandbox and returns its harness. */
export const load = async (options: Options = {}): Promise<Loaded> => {
  const root: string = await trackedRoot();
  const started: Started = await start(root, options);
  return {
    ...{ context: started.context, editor: started.editor },
    ...{ permissionRequests: started.permissionRequests, root },
  };
};

/** Creates a real temporary command directory. */
export const makeCommandPath = async (prefix: string): Promise<string> => await fs.realpath(await trackedRoot(prefix));

/** Writes an executable Node probe script into a command directory. */
export const writeProbe = async function writeProbe(dir: string, body: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const file: string = path.join(dir, 'fs-command-probe');
  await fs.writeFile(
    file,
    `#!${process.execPath}\n${body}\n`,
    { mode: OCTAL_755 },
  );
  await fs.chmod(file, OCTAL_755);
};
