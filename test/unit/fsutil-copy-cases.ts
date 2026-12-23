import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  execFileAsync,
  expectCode,
  expectFsError,
  expectInterrupted,
  makeLink,
  seed,
} from './fsutil-support.js';
import {
  type CopyOptions,
  copyTree,
  ensureParent,
  preserve,
} from '../../src/core/fsutil.js';
import {
  magic0,
  magic1,
  magic10000,
  magic2,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { isLinkCopy } from '../../src/core/fsutil-copy-base.js';
import { namedKey153 } from '../named-keys.js';

type CaseFn = (root: string) => Promise<void>;

const SKIP_COPIES: readonly (readonly [
  string,
  CopyOptions,
  number,
])[] = [
  [
    'newer',
    { concurrency: magic1, update: true },
    magic0,
  ],
  [
    'existing',
    { concurrency: magic1 },
    magic1,
  ],
  [
    'existing',
    { concurrency: magic1, noClobber: true },
    magic0,
  ],
];

const copyOnSignal = function copyOnSignal(
  src: string,
  root: string,
): (signal: DeepReadonly<AbortSignal>) => Promise<number> {
  return async (signal: DeepReadonly<AbortSignal>): Promise<number> => await copyTree(
    path.join(src, 'sub/a'),
    path.join(root, 'aborted'),
    { concurrency: magic1, signal },
  );
};

const copyDefaultTargets = async function copyDefaultTargets(root: string, src: string): Promise<void> {
  const dest: string = path.join(root, 'dest');
  const copied: number = await copyTree(src, dest, {
    concurrency: magic2,
    dereference: false,
    preserve: true,
    recursive: true,
  });
  expect(copied).toBeGreaterThan(magic0);
  expect((await fs.lstat(path.join(dest, 'link'))).isSymbolicLink()).toBe(true);
  expect(isLinkCopy(await fs.lstat(path.join(src, 'link')), { concurrency: magic1 })).toBe(false);
  expect(
    await copyTree(src, path.join(root, 'dest-default'), {
      concurrency: magic1,
      dereference: false,
      recursive: true,
    }),
  ).toBeGreaterThan(magic0);
};

const copySkipTargets = async function copySkipTargets(root: string, src: string): Promise<void> {
  await fs.writeFile(path.join(root, 'newer'), 'new');
  await fs.utimes(
    path.join(root, 'newer'),
    new Date(),
    new Date(Date.now() + magic10000),
  );
  await eachSequential(SKIP_COPIES, async ([
    target,
    options,
    expected,
  ]): Promise<void> => {
    expect(await copyTree(
      path.join(src, 'sub/a'),
      path.join(root, target),
      options,
    )).toBe(expected);
  });
};

const copyAbortAndLink = async function copyAbortAndLink(root: string, src: string): Promise<void> {
  await expectCode(copyTree(
    src,
    path.join(root, 'x'),
    { concurrency: magic1 },
  ), 'not-file');
  await expectInterrupted(copyOnSignal(src, root));
  await fs.writeFile(path.join(root, 'symlink-source'), 'x');
  await fs.unlink(path.join(root, 'existing'));
  await makeLink(
    root,
    'existing',
    path.join(root, 'symlink-source'),
  );
  expect(
    await copyTree(path.join(src, 'link'), path.join(root, 'existing'), {
      concurrency: magic1,
      dereference: false,
    }),
  ).toBe(magic1);
  expect((await fs.lstat(path.join(root, 'existing'))).isSymbolicLink()).toBe(true);
};

const copyFilesCase: CaseFn = async root => {
  await seed(root, { [namedKey153]: 'a' });
  await makeLink(
    root,
    'src/link',
    'sub/a',
  );
  const src: string = path.join(root, 'src');
  await copyDefaultTargets(root, src);
  await copySkipTargets(root, src);
  await copyAbortAndLink(root, src);
};

const copySpecialFilesCase: CaseFn = async root => {
  const fifo: string = path.join(root, 'fifo');
  await execFileAsync('mkfifo', [fifo]);
  await expectCode(copyTree(
    fifo,
    path.join(root, 'copy'),
    { concurrency: magic1 },
  ), 'unsupported');
  await fs.writeFile(path.join(root, 'file'), 'x');
  await expectFsError(ensureParent(path.join(root, 'file/child')));
  await expectFsError(preserve(path.join(root, 'missing'), await fs.lstat(path.join(root, 'file'))));
};

const rows: readonly (readonly [string, CaseFn])[] = [
  ['copies files, directories, symlinks and skips newer targets', copyFilesCase],
  ['rejects special files and reports parent errors', copySpecialFilesCase],
];

export const COPY_CASES: readonly Case[] = rows.map(([name, check]: readonly [string, CaseFn]): Case => [name, check]);
