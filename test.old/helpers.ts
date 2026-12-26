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

/** Creates an empty temporary directory under the OS temp root. */
export const makeRoot = async function makeRoot(prefix: string = 'fs-plugin-test-'): Promise<string> {
  return await fs.mkdtemp(path.join(os.tmpdir(), prefix));
};

/** Creates a sandbox with a temporary root registered for teardown. */
export const makeSandbox = async (prefix: string = 'fs-plugin-test-'): Promise<{ root: string; sb: Sandbox }> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  const sb: Sandbox = await Sandbox.create(root);
  return { root, sb };
};

/** Paths to the secret fixture outside the sandbox. */
interface OutsideFixture {
  dir: string;
  file: string;
}

/** Creates a temporary directory containing a secret file outside the sandbox. */
export const makeOutside = async function makeOutside(): Promise<OutsideFixture> {
  const dir: string = await makeRoot('fs-plugin-outside-');
  const file: string = path.join(dir, 'secret.txt');
  await fs.writeFile(file, 'secret\n');
  return { dir, file };
};

/** Yields one buffer for the provided string or buffer. */
export const bufferStream = async function *bufferStream(data: DeepReadonly<string | Buffer>): AsyncGenerator<Buffer> {
  await Promise.resolve();
  yield typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
};
