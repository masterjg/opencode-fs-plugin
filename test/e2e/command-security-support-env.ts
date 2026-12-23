import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  makeOutside,
  makePluginHarness,
  makeSandbox,
} from '../helpers.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import { setupContext, trackedRoot } from './plugin-support-harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { EditorTool } from './command-security-support.js';
import { magic0o755 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import plugin from '../../src/index.js';
import type { Sandbox } from '../../src/core/sandbox.js';

type AsyncString = Promise<string>;

interface LoadedPlugin {
  readonly harness: ReturnType<typeof makePluginHarness>;
  readonly root: string;
  readonly tools: readonly EditorTool[];
}

/**
 * Creates and registers a temporary root for teardown.
 *
 * @param prefix - Temporary directory name prefix.
 * @returns The new root.
 */
export const temp = trackedRoot;

/**
 * Creates an empty sandbox with its root registered for teardown.
 *
 * @returns The sandbox.
 */
export const sandbox = async (): Promise<Sandbox> => (await makeSandbox('fs-security-')).sb;

/**
 * Creates a temporary directory outside the sandbox with a secret file.
 *
 * @returns The outside directory and its secret file.
 */
export const outside = async (): Promise<{ dir: string; file: string }> => {
  const value: { dir: string; file: string } = await makeOutside();
  runtimeRoots().push(value.dir);
  return value;
};

/**
 * Creates a chmodded target directory outside the sandbox.
 *
 * @returns The target directory.
 */
export const outsideTarget = async (): AsyncString => {
  const target: string = path.join((await outside()).dir, 'target');
  await fs.mkdir(target);
  await fs.chmod(target, magic0o755);
  return target;
};

/**
 * Links the canonical outside directory into the sandbox root.
 *
 * @param root - Sandbox root that receives the link.
 * @returns The canonical outside directory.
 */
export const outsideLink = async (root: string): AsyncString => {
  const { dir }: { dir: string } = await outside();
  const real: string = await fs.realpath(dir);
  await fs.symlink(
    real,
    path.join(root, 'outside-link'),
    'dir',
  );
  return real;
};

/**
 * Registers the plugin and returns its tools.
 *
 * @param harness - Plugin harness to activate.
 * @returns The registered tools.
 */
export const activate = async (
  harness: DeepReadonly<ReturnType<typeof makePluginHarness>>,
): Promise<readonly EditorTool[]> => {
  const cleanup: Awaited<ReturnType<typeof plugin.setup>> = await plugin.setup(setupContext(harness.context));
  if (typeof cleanup === 'function') {
    runtimeCleanups().push(cleanup);
  }
  return harness.editor.tools;
};

/**
 * Registers the plugin on a fresh root and returns the harness.
 *
 * @param prefix - Root directory name prefix.
 * @param options - Plugin options.
 * @returns The root, harness and tools.
 */
export const loadPlugin = async (prefix: string): Promise<LoadedPlugin> => {
  const root: string = await temp(prefix);
  const harness: ReturnType<typeof makePluginHarness> = makePluginHarness(root);
  return {
    harness,
    root,
    tools: await activate(harness),
  };
};

/**
 * Finds one registered tool by name.
 *
 * @param tools - Registered tools.
 * @param name - Tool name.
 * @returns The matching tool.
 */
export const toolNamed = (tools: DeepReadonly<readonly EditorTool[]>, name: string): EditorTool => {
  const found: EditorTool | undefined = tools.find((entry: DeepReadonly<EditorTool>): boolean => entry.name === name);
  if (found === NO_VALUE) {
    throw new Error(`missing ${name} tool`);
  }
  return found;
};
