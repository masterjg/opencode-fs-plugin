import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  type CheckFn,
  failer,
  type Hook,
  runnerFor,
  seed,
  stdoutOf,
} from './edge-support.js';
import { type ChildProcess, execFile } from 'node:child_process';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { NUMBER_5000 } from '../numbers.js';
import { OCTAL_600 } from '../../src/core/numbers-base.js';
import { once } from 'node:events';
import type { RunSpecResult } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withProperty } from '../values.js';

/** Returns the find metadata count for one invocation. */
const foundBy = async (
  sb: DeepReadonly<Sandbox>,
  input: unknown,
): Promise<unknown> => {
  const outcome: RunSpecResult<unknown> = await runnerFor(findTool)(sb, input);
  return outcome.result.metadata.found;
};

/** Runs mkfifo for one target. */
const fifoAt = async function fifoAt(target: string): Promise<void> {
  const child: ChildProcess = execFile('mkfifo', [target]);
  await new Promise<void>((resolve, reject): void => {
    child.once('error', reject);
    child.once('close', (code: number | null): void => {
      if (code === ZERO) {
        resolve();
      } else {
        reject(new Error(`mkfifo exited ${String(code)}`));
      }
    });
  });
};

/** Seeds the diff read-failure fixture. */
export const diffBefore: Hook = async function diffBefore(context): Promise<void> {
  const { root, sb } = context;
  await seed(root, { locked: 'b', open: 'a' });
  const locked: string = path.join(root, 'locked');
  await fs.chmod(locked, ZERO);
  try {
    await failer(sb, 'access')(diffTool, { left: 'open', right: 'locked' });
  } finally {
    await fs.chmod(locked, OCTAL_600);
  }
  const diffEntries = { ...withProperty('left/only-left', 'a'), ...withProperty('right/only-right', 'b') };
  await seed(root, diffEntries);
};

/** Seeds hard links and a cross-filesystem mount for du. */
export const duBefore: Hook = async (context): Promise<void> => {
  const { root, sb } = context;
  const weight: string = 'x'.repeat(NUMBER_5000);
  await seed(root, { ...withProperty('tree/a', weight) });
  await fs.link(path.join(root, 'tree/a'), path.join(root, 'tree/b'));
  const names: string[] = ['tree/a', 'tree/b'].map((name: string): string => path.join(root, name));
  const listing: string = stdoutOf(await runnerFor(duTool)(sb, { all: true, paths: ['.'] }));
  const rows: string[] = listing.trim().split('\n')
    .filter(
      (line: string): boolean => names.some((name: string): boolean => line.endsWith(name)),
    );
  expect(rows).toHaveLength(TWO);
  expect(rows.filter((line: string): boolean => line.startsWith('0\t'))).toHaveLength(ONE);
  const shm: string = await fs.mkdtemp('/dev/shm/fs-plugin-du-');
  runtimeRoots().push(shm);
  await seed(shm, { far: 'z' });
  await fs.symlink(shm, path.join(root, 'mnt'));
};

/** Asserts diff one-sided entry output. */
export const diffCheck: CheckFn = async (result, { root }): Promise<void> => {
  await Promise.resolve();
  for (const side of ['left', 'right']) {
    expect(stdoutOf(result)).toContain(`Only in ${path.join(root, side)}: only-${side}`);
  }
};

/** Asserts du cross-filesystem behavior. */
export const duCheck: CheckFn = async (result, context): Promise<void> => {
  const { root, sb } = context;
  const mount: string = path.join(root, 'mnt');
  const across: string = stdoutOf(await runnerFor(duTool)(sb, { follow: true, paths: ['.'] }));
  expect(across).toContain(mount);
  expect(stdoutOf(result).includes(mount)).toBe(false);
};

/** Seeds find paths, shallow roots and special file types. */
export const findBefore: Hook = async ({ root, sb }): Promise<void> => {
  await seed(root, { ...withProperty('a.txt', 'a'), ...withProperty('b.txt', 'b') });
  expect(await foundBy(sb, { name: '*.txt' })).toBe(TWO);
  const shallow = { ...{ maxDepth: ZERO, name: 'a.txt' }, ...{ paths: ['.'] } };
  expect(await foundBy(sb, shallow)).toBe(ZERO);
  expect(await foundBy(sb, { name: 'b.txt', paths: ['a.txt'] })).toBe(ZERO);
  await fifoAt(path.join(root, 'pipe'));
  expect(await foundBy(sb, { paths: ['.'], type: 'p' })).toBe(ONE);
  const socket: string = path.join(root, 'sock');
  const server: net.Server = net.createServer();
  server.listen(socket);
  await once(server, 'listening');
  try {
    expect(await foundBy(sb, { paths: ['.'], type: 's' })).toBe(ONE);
  } finally {
    server.close();
    await once(server, 'close');
  }
  await fs.symlink('a.txt', path.join(root, 'link'));
};
