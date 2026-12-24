import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  caseRow,
  COPY_ONE,
  expectCopyFail,
  linkFor,
} from './fsutil-support.js';
import type { CopyOptions } from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';

const copyBlockerCase = async function copyBlockerCase(root: string, source: string): Promise<void> {
  await fs.mkdir(source);
  await fs.writeFile(path.join(source, 'a'), 'a');
  const blocker: string = path.join(root, 'blocker');
  await fs.writeFile(blocker, 'x');
  await expectCopyFail(
    source,
    blocker,
    { concurrency: mv('magic1'), recursive: true },
    'exists',
  );
};

const copyLoopCase = async function copyLoopCase(root: string, source: string): Promise<void> {
  await linkFor(root)('loop', 'loop');
  const failures: readonly (readonly [CopyOptions, string])[] = [
    [{ concurrency: mv('magic1') }, 'access'],
    [{ concurrency: mv('magic1'), update: true }, 'access'],
  ];
  const from: string = path.join(source, 'a');
  const to: string = path.join(root, 'loop/x');
  await eachSequential(failures, async (entry: DeepReadonly<readonly [CopyOptions, string]>): Promise<void> => {
    const [options, code] = entry;
    await expectCopyFail(
      from,
      to,
      options,
      code,
    );
  });
};

const restoreMode = async (file: string, mode: number): Promise<void> => await fs.chmod(file, mode);

const copyLongCase = async function copyLongCase(root: string, source: string): Promise<void> {
  const linkTarget: string = path.join(source, 'a');
  await linkFor(root)('src-link', linkTarget);
  await expectCopyFail(
    path.join(root, 'src-link'),
    path.join(root, 'x'.repeat(mv('magic300'))),
    { concurrency: mv('magic1'), dereference: false },
    'io',
  );
  const unreadable: string = path.join(root, 'unreadable.txt');
  await fs.writeFile(unreadable, 'x');
  await fs.chmod(unreadable, mv('magic0o000'));
  const blockedTarget: string = path.join(root, 'blocked-copy.txt');
  try {
    await expectCopyFail(
      unreadable,
      blockedTarget,
      COPY_ONE,
      'access',
    );
  } finally {
    await restoreMode(unreadable, mv('magic0o600'));
  }
};

export const COPY_ERROR_CASES: readonly Case[] = [
  caseRow('maps copy failures for an existing target, a link loop and a long name', async root => {
    const source: string = path.join(root, 'src');
    await copyBlockerCase(root, source);
    await copyLoopCase(root, source);
    await copyLongCase(root, source);
  }),
];
