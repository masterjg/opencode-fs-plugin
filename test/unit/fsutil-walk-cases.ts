import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  entryPaths,
  expectCode,
  expectFsError,
  expectInterrupted,
  expectWalks,
  hiddenEntries,
  makeLink,
  names,
  seed,
} from './fsutil-support.js';
import {
  magic1,
  magic2,
  magic4,
} from '../magic-numbers.js';
import {
  namedKey108,
  namedKey109,
  namedKey97,
  namedKey98,
} from '../named-keys.js';
import { walkAll, type WalkEntry } from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

type CaseFn = (root: string) => Promise<void>;

const walkOnSignal = function walkOnSignal(
  dir: string,
): (signal: DeepReadonly<AbortSignal>) => Promise<WalkEntry[]> {
  return async (signal: DeepReadonly<AbortSignal>): Promise<WalkEntry[]> => await walkAll(
    dir,
    { recursive: true, signal },
  );
};

const walkDepthCases = async function walkDepthCases(dir: string): Promise<void> {
  await expectWalks(dir, [
    [
      { maxDepth: magic1, recursive: true },
      ['sub'],
      ['deep'],
    ],
    [
      { recursive: true },
      [],
      ['.hidden'],
    ],
    [
      { includeHidden: true, recursive: false },
      ['a'],
      ['deep'],
    ],
  ]);
};

const walkHiddenCase: CaseFn = async root => {
  await seed(root, {
    [namedKey97]: 'h',
    [namedKey98]: 'a',
    [namedKey108]: 'd',
  });
  const dir: string = path.join(root, 'dir');
  expect(await names(dir, { includeHidden: true, recursive: true })).toEqual(
    expect.arrayContaining([
      'a',
      '.hidden',
      'sub',
    ]),
  );
  await walkDepthCases(dir);
  await expectFsError(walkAll(path.join(root, 'missing')));
};

const walkSymlinkCase: CaseFn = async root => {
  await fs.mkdir(path.join(root, 'target'));
  await fs.writeFile(path.join(root, 'target/a'), 'a');
  await fs.mkdir(path.join(root, 'dir'));
  await makeLink(
    root,
    'dir/link',
    path.join(root, 'target'),
  );
  const dir: string = path.join(root, 'dir');
  expect(await names(dir, { followSymlinks: true, recursive: true })).toContain('a');
  await expectInterrupted(walkOnSignal(dir));
};

const walkConcurrentCase: CaseFn = async root => {
  await seed(root, {
    [namedKey97]: 'h',
    [namedKey98]: 'a',
    [namedKey109]: 'd',
  });
  const dir: string = path.join(root, 'dir');
  const sequential: string[] = entryPaths(await hiddenEntries(dir, magic1));
  const concurrent: WalkEntry[] = await hiddenEntries(dir, magic4);
  expect(entryPaths(concurrent)).toEqual(sequential);
  await expectWalks(dir, [
    [
      {
        concurrency: magic2,
        maxDepth: magic1,
        recursive: true,
      },
      [],
      ['deep'],
    ],
    [
      { concurrency: magic2, recursive: false },
      ['a', 'sub'],
      ['deep'],
    ],
  ]);
};

const walkUnreadableCase: CaseFn = async root => {
  await fs.mkdir(path.join(root, 'dir'), { recursive: true });
  await makeLink(
    root,
    'dir/dangling',
    'missing',
  );
  const dir: string = path.join(root, 'dir');
  expect(
    await names(dir, {
      concurrency: magic2,
      followSymlinks: true,
      recursive: true,
    }),
  ).not.toContain('dangling');
  expect(await names(dir, { concurrency: magic2, recursive: true })).toContain('dangling');
  await expectInterrupted(walkOnSignal(dir));
  await expectFsError(walkAll(path.join(root, 'missing'), { recursive: true }));
};

const walkLoopCase: CaseFn = async root => {
  const looping: string = path.join(root, 'looping');
  await fs.mkdir(looping);
  await makeLink(
    root,
    'looping/loop',
    'loop',
  );
  await expectCode(walkAll(looping, { followSymlinks: true }), 'access');
  const dangling: string = path.join(root, 'dangling');
  await fs.mkdir(dangling);
  await makeLink(
    root,
    'dangling/gone',
    'missing',
  );
  expect(await names(dangling, { followSymlinks: true, recursive: true })).toEqual([]);
};

const rows: readonly (readonly [string, CaseFn])[] = [
  ['walks recursively with hidden and depth controls', walkHiddenCase],
  ['walks symlinks when requested and stops on abort', walkSymlinkCase],
  ['collects trees concurrently in depth-first order', walkConcurrentCase],
  ['skips unreadable symlink targets while walking concurrently', walkUnreadableCase],
  ['reports a stat failure for a link loop and skips a dangling entry', walkLoopCase],
];

export const WALK_CASES: readonly Case[] = rows.map(([name, check]: readonly [string, CaseFn]): Case => [name, check]);
