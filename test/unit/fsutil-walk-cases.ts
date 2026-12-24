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
  linkFor,
  names,
  seed,
} from './fsutil-support.js';
import {
  FOUR,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { walkAll, type WalkEntry } from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { withProperty } from '../values.js';

type CaseFn = (root: string) => Promise<void>;

const walkOnSignalFor = function walkOnSignalFor(
  dir: string,
): (signal: DeepReadonly<AbortSignal>) => Promise<WalkEntry[]> {
  return async (signal: DeepReadonly<AbortSignal>): Promise<WalkEntry[]> => {
    const entries: readonly WalkEntry[] = await walkAll(dir, { recursive: true, signal });
    return [...entries];
  };
};

const dirWithLink = async (
  root: string,
  name: string,
  entry: readonly [string, string],
): Promise<string> => {
  const dir: string = path.join(root, name);
  await fs.mkdir(dir);
  await linkFor(root)(`${name}/${entry[ZERO]}`, entry[ONE]);
  return dir;
};

const rows: readonly (readonly [string, CaseFn])[] = [
  ['walks recursively with hidden and depth controls', async (root): Promise<void> => {
    await seed(root, {
      ...{ ...withProperty('dir/.hidden', 'h'), ...withProperty('dir/a', 'a') },
      ...{ ...withProperty('dir/sub/deep', 'd') },
    });
    const dir: string = path.join(root, 'dir');
    expect(await names(dir, { includeHidden: true, recursive: true })).toEqual(expect.arrayContaining([
      'a',
      '.hidden',
      'sub',
    ]));
    await expectWalks(dir, [
      [
        { maxDepth: ONE, recursive: true },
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
    await expectFsError(walkAll(path.join(root, 'missing')));
  }],
  ['walks symlinks when requested and stops on abort', async (root): Promise<void> => {
    await fs.mkdir(path.join(root, 'target'));
    await fs.writeFile(path.join(root, 'target/a'), 'a');
    await fs.mkdir(path.join(root, 'dir'));
    await linkFor(root)('dir/link', path.join(root, 'target'));
    const dir: string = path.join(root, 'dir');
    expect(await names(dir, { followSymlinks: true, recursive: true })).toContain('a');
    await expectInterrupted(walkOnSignalFor(dir));
  }],
  ['collects trees concurrently in depth-first order', async (root): Promise<void> => {
    await seed(root, {
      ...{ ...withProperty('dir/.hidden', 'h'), ...withProperty('dir/a', 'a') },
      ...{ ...withProperty('dir/sub/deep/file', 'd') },
    });
    const dir: string = path.join(root, 'dir');
    const sequential: string[] = entryPaths(await hiddenEntries(dir, ONE));
    expect(entryPaths(await hiddenEntries(dir, FOUR))).toEqual(sequential);
    await expectWalks(dir, [
      [
        { ...{ concurrency: TWO, maxDepth: ONE }, ...{ recursive: true } },
        [],
        ['deep'],
      ],
      [
        { concurrency: TWO, recursive: false },
        ['a', 'sub'],
        ['deep'],
      ],
    ]);
  }],
  ['skips unreadable symlink targets while walking concurrently', async (root): Promise<void> => {
    await fs.mkdir(path.join(root, 'dir'), { recursive: true });
    await linkFor(root)('dir/dangling', 'missing');
    const dir: string = path.join(root, 'dir');
    const linked: readonly string[] = await names(
      dir,
      { ...{ concurrency: TWO, followSymlinks: true }, ...{ recursive: true } },
    );
    expect(linked).not.toContain('dangling');
    expect(await names(dir, { concurrency: TWO, recursive: true })).toContain('dangling');
    await expectInterrupted(walkOnSignalFor(dir));
    await expectFsError(walkAll(path.join(root, 'missing'), { recursive: true }));
  }],
  ['reports a stat failure for a link loop and skips a dangling entry', async (root): Promise<void> => {
    const looping: string = await dirWithLink(
      root,
      'looping',
      ['loop', 'loop'],
    );
    await expectCode(walkAll(looping, { followSymlinks: true }), 'access');
    const dangling: string = path.join(root, 'dangling');
    await fs.mkdir(dangling);
    await linkFor(root)('dangling/gone', 'missing');
    expect(await names(dangling, { followSymlinks: true, recursive: true })).toEqual([]);
  }],
];

export const WALK_CASES: readonly Case[] = rows.map(([name, check]: readonly [string, CaseFn]): Case => [name, check]);
