import * as path from 'node:path';
import {
  fixture,
  rejectAs,
  scratch,
} from './core-error-mapping-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Fault } from './fault-proxy.js';
import { Sandbox } from '../../src/core/sandbox.js';

/** Creates an env file fixture inside a tracked scratch directory. */
export const envFile = async (): Promise<string> => await fixture(await scratch(), ['.env', 'A=1\n']);

/** Creates a source and destination fixture pair. */
export const sourceFixture = async (): Promise<{ destination: string; source: string }> => {
  const root: string = await scratch();
  const source: string = await fixture(root, ['source.txt', 's']);
  return { destination: path.join(root, 'destination.txt'), source };
};

/** Creates a sandbox and its root. */
export const sandboxFixture = async (): Promise<{ root: string; sandbox: Sandbox }> => {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  const built: { root: string; sandbox: Sandbox } = { root, sandbox };
  return built;
};

/** Runs an operation with one injected fault and asserts the rejection shape. */
export const rejectFault = async (
  fault: DeepReadonly<Fault>,
  match: DeepReadonly<Record<string, unknown>>,
  run: () => Promise<unknown>,
): Promise<void> => await rejectAs({
  fault,
  match,
  run,
});
