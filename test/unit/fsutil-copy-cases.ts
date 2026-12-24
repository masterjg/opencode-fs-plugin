import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  caseRow,
  COPY_ONE,
  execFileAsync,
  expectCopyFail,
  expectFsError,
  expectInterrupted,
  linkFor,
  seed,
} from './fsutil-support.js';
import {
  type CopyOptions,
  copyTree,
  ensureParent,
  preserve,
} from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { isLinkCopy } from '../../src/core/fsutil-copy-base.js';
import { mv } from '../magic-numbers.js';
import { namedKey153 } from '../named-keys.js';

const NO_CLOBBER: CopyOptions = { concurrency: mv('magic1'), noClobber: true };

const SKIP_COPIES: readonly (readonly [
  string,
  CopyOptions,
  number,
])[] = [
  [
    'newer',
    { concurrency: mv('magic1'), update: true },
    mv('magic0'),
  ],
  [
    'existing',
    { concurrency: mv('magic1') },
    mv('magic1'),
  ],
  [
    'existing',
    NO_CLOBBER,
    mv('magic0'),
  ],
];

const isSymlink = async (target: string): Promise<boolean> => (await fs.lstat(target)).isSymbolicLink();

const copyTargets = async (root: string, src: string): Promise<void> => {
  const dest: string = path.join(root, 'dest');
  expect(await copyTree(
    src,
    dest,
    { ...{ concurrency: mv('magic2'), dereference: false }, ...{ preserve: true, recursive: true } },
  )).toBeGreaterThan(mv('magic0'));
  expect(await isSymlink(path.join(dest, 'link'))).toBe(true);
  expect(isLinkCopy(await fs.lstat(path.join(src, 'link')), { concurrency: mv('magic1') })).toBe(false);
  expect(await copyTree(
    src,
    path.join(root, 'dest-default'),
    { ...{ concurrency: mv('magic1'), dereference: false }, ...{ recursive: true } },
  )).toBeGreaterThan(mv('magic0'));
};

const copySkips = async (root: string, src: string): Promise<void> => {
  await fs.writeFile(path.join(root, 'newer'), 'new');
  await fs.utimes(
    path.join(root, 'newer'),
    new Date(),
    new Date(Date.now() + mv('magic10000')),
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

const copyAbort = async (root: string, src: string): Promise<void> => {
  const xTarget: string = path.join(root, 'x');
  await expectCopyFail(
    src,
    xTarget,
    COPY_ONE,
    'not-file',
  );
  const copyOnSignal = async (signal: DeepReadonly<AbortSignal>): Promise<number> => await copyTree(
    path.join(src, 'sub/a'),
    path.join(root, 'aborted'),
    { concurrency: mv('magic1'), signal },
  );
  await expectInterrupted(copyOnSignal);
  await fs.writeFile(path.join(root, 'symlink-source'), 'x');
  await fs.unlink(path.join(root, 'existing'));
  await linkFor(root)('existing', path.join(root, 'symlink-source'));
  expect(await copyTree(
    path.join(src, 'link'),
    path.join(root, 'existing'),
    { concurrency: mv('magic1'), dereference: false },
  )).toBe(mv('magic1'));
  const existing: string = path.join(root, 'existing');
  expect(await isSymlink(existing)).toBe(true);
};

export const COPY_CASES: readonly Case[] = [
  caseRow('copies files, directories, symlinks and skips newer targets', async root => {
    await seed(root, { [namedKey153]: 'a' });
    await linkFor(root)('src/link', 'sub/a');
    const src: string = path.join(root, 'src');
    await copyTargets(root, src);
    await copySkips(root, src);
    await copyAbort(root, src);
  }),
  caseRow('rejects special files and reports parent errors', async root => {
    const fifo: string = path.join(root, 'fifo');
    await execFileAsync('mkfifo', [fifo]);
    const copyTarget: string = `${root}/copy`;
    await expectCopyFail(
      fifo,
      copyTarget,
      { concurrency: mv('magic1') },
      'unsupported',
    );
    await fs.writeFile(path.join(root, 'file'), 'x');
    await expectFsError(ensureParent(path.join(root, 'file/child')));
    await expectFsError(preserve(path.join(root, 'missing'), await fs.lstat(path.join(root, 'file'))));
  }),
];
