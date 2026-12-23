import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  fails,
  seed,
  stdoutOf,
} from './edge-support.js';
import {
  magic0,
  magic0o000,
  magic0o600,
  magic1,
  magic2,
  magic5000,
} from '../magic-numbers.js';
import {
  namedKey119,
  namedKey142,
  namedKey162,
  namedKey70,
  namedKey74,
} from '../named-keys.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { duTool } from '../../src/tools/du.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { runtimeRoots } from '../setup-runtime.js';

/** Seeds the diff read-failure fixture. */
export const diffBefore = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { locked: 'b', open: 'a' });
  await fs.chmod(path.join(root, 'locked'), magic0o000);
  try {
    await fails(
      diffTool,
      { left: 'open', right: 'locked' },
      sb,
      'access',
    );
  } finally {
    await fs.chmod(path.join(root, 'locked'), magic0o600);
  }
  await seed(root, { [namedKey119]: 'a', [namedKey142]: 'b' });
};

/** Asserts diff one-sided entry output. */
export const diffCheck = async (
  result: DeepReadonly<RunSpecResult<never>>,
  { root }: DeepReadonly<CaseContext>,
): Promise<void> => {
  await Promise.resolve();
  expect(stdoutOf(result)).toContain(`Only in ${path.join(root, 'left')}: only-left`);
  expect(stdoutOf(result)).toContain(`Only in ${path.join(root, 'right')}: only-right`);
};

/** Seeds hard links and a cross-filesystem mount for du. */
export const duBefore = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { [namedKey162]: 'x'.repeat(magic5000) });
  await fs.link(path.join(root, 'tree/a'), path.join(root, 'tree/b'));
  const rows: string[] = stdoutOf(await runSpec(
    duTool,
    { all: true, paths: ['.'] },
    sb,
  ))
    .trim()
    .split('\n')
    .filter(
      (line: string): boolean => line.endsWith(path.join(root, 'tree/a'))
        || line.endsWith(path.join(root, 'tree/b')),
    );
  expect(rows).toHaveLength(magic2);
  expect(rows.filter((line: string): boolean => line.startsWith('0\t'))).toHaveLength(magic1);
  const shm: string = await fs.mkdtemp('/dev/shm/fs-plugin-du-');
  runtimeRoots().push(shm);
  await seed(shm, { far: 'z' });
  await fs.symlink(shm, path.join(root, 'mnt'));
};

/** Asserts du cross-filesystem behavior. */
export const duCheck = async (
  result: DeepReadonly<RunSpecResult<never>>,
  { root, sb }: DeepReadonly<CaseContext>,
): Promise<void> => {
  const across: string = stdoutOf(await runSpec(
    duTool,
    { follow: true, paths: ['.'] },
    sb,
  ));
  expect(across).toContain(path.join(root, 'mnt'));
  expect(stdoutOf(result).includes(path.join(root, 'mnt'))).toBe(false);
};

const findDefaultChecks = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { [namedKey70]: 'a', [namedKey74]: 'b' });
  expect((await runSpec(
    findTool,
    { name: '*.txt' },
    sb,
  )).result.metadata.found).toBe(magic2);
  expect(
    (
      await runSpec(
        findTool,
        {
          maxDepth: magic0,
          name: 'a.txt',
          paths: ['.'],
        },
        sb,
      )
    ).result.metadata.found,
  ).toBe(magic0);
  expect((await runSpec(
    findTool,
    { name: 'b.txt', paths: ['a.txt'] },
    sb,
  )).result.metadata.found).toBe(magic0);
};

const fifoAndCheck = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const fifo: string = path.join(root, 'pipe');
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
    execFile('mkfifo', [fifo], (error: DeepReadonly<Error | null>): void => {
      if (error === null) {
        resolve();
      } else {
        reject(errorOf(error));
      }
    });
  });
  expect((await runSpec(
    findTool,
    { paths: ['.'], type: 'p' },
    sb,
  )).result.metadata.found).toBe(magic1);
};

const socketAndCheck = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const socket: string = path.join(root, 'sock');
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: () => void): void => {
    server.listen(socket, resolve);
  });
  try {
    expect((await runSpec(
      findTool,
      { paths: ['.'], type: 's' },
      sb,
    )).result.metadata.found).toBe(magic1);
  } finally {
    await new Promise<void>((resolve: () => void): void => {
      server.close((): void => resolve());
    });
  }
  await fs.symlink('a.txt', path.join(root, 'link'));
};

/** Seeds find paths, shallow roots and special file types. */
export const findBefore = async (context: DeepReadonly<CaseContext>): Promise<void> => {
  await findDefaultChecks(context);
  await fifoAndCheck(context);
  await socketAndCheck(context);
};
