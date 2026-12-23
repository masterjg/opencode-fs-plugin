import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { DeepReadonly } from '../src/core/readonly.js';
import { pathExists } from '../src/core/fsutil.js';
import { runtimeRoots } from './setup-runtime.js';
import { Sandbox } from '../src/core/sandbox.js';

export { pathExists };
export {
  invokeToolSpec,
  prepareRun,
  runContextOf,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from './helpers-run.js';
export {
  makePluginHarness,
  makeToolContext,
  type FakeEditor,
  type FakePluginContext,
  type FakeToolContext,
} from './helpers-plugin.js';

/**
 * Creates an empty temporary directory under the OS temp root.
 *
 * @param prefix - Directory name prefix.
 * @returns The temporary directory path.
 */
export const makeRoot = async function makeRoot(prefix: string = 'fs-plugin-test-'): Promise<string> {
  return await fs.mkdtemp(path.join(os.tmpdir(), prefix));
};

/**
 * Creates a sandbox with a temporary root registered for teardown.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The sandbox and its root.
 */
export const makeSandbox = async (prefix: string = 'fs-plugin-test-'): Promise<{ root: string; sb: Sandbox }> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  return { root, sb: await Sandbox.create(root) };
};

/**
 * Creates a temporary directory containing a secret file outside the sandbox.
 *
 * @returns The outside directory and secret file.
 */
export const makeOutside = async function makeOutside(): Promise<{ dir: string; file: string }> {
  const dir: string = await makeRoot('fs-plugin-outside-');
  const file: string = path.join(dir, 'secret.txt');
  await fs.writeFile(file, 'secret\n');
  return { dir, file };
};

/**
 * Yields one buffer for the provided string or buffer.
 *
 * @param data - Text or buffer to yield.
 * @returns An async stream with one chunk.
 */
export const bufferStream = async function *bufferStream(data: DeepReadonly<string | Buffer>): AsyncGenerator<Buffer> {
  await Promise.resolve();
  yield typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
};
