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
export const sourceFixture = async function sourceFixture(): Promise<{ destination: string; source: string }> {
  const root: string = await scratch();
  const source: string = await fixture(root, ['source.txt', 's']);
  const destination: string = path.join(root, 'destination.txt');
  const result = { destination, source };
  return result;
};

interface SandboxFixture {
  readonly root: string;
  readonly sandbox: Sandbox;
}

/** Creates a sandbox and its root. */
export const sandboxFixture = async (): Promise<SandboxFixture> => {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  return Object.freeze({ root, sandbox });
};

/** Runs an operation with one injected fault and asserts the rejection shape. */
export const rejectFault = async (
  fault: DeepReadonly<Fault>,
  match: DeepReadonly<Record<string, unknown>>,
  run: () => Promise<unknown>,
): Promise<void> => {
  const request = { ...{ fault, match }, ...{ run } };
  await rejectAs(request);
};

/** Runs one operation with a code fault at a path and asserts the code. */
export const rejectOp = async (
  run: () => Promise<unknown>,
  op: string,
  pathName: string,
  code: string = 'EACCES',
  match: Readonly<Record<string, unknown>> = { code: 'access' },
): Promise<void> => await rejectFault(
  { ...{ code, op }, ...{ path: pathName } },
  match,
  run,
);
