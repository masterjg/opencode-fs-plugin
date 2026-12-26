import * as path from 'node:path';
import { expect, it } from 'vitest';
import { DefaultErrorNormalizer } from '@/core/support/errors/default-error-normalizer.js';
import { DefaultTreeWalker } from '@/core/fs/traversal/default-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { TestRuntime } from '../../../support/test-runtime.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface SeededWalk { readonly dir: string }

const makeWalker = (runtime: Ro<TestRuntime>): DefaultTreeWalker => new DefaultTreeWalker(
  runtime,
  new DefaultErrorNormalizer(),
  new EnvironmentConcurrencyResolver(runtime),
);

const namesOf = (entries: Ro<readonly WalkEntry[]>): string[] => entries.map(
  (entry: Ro<WalkEntry>): string => entry.name,
);

const seedWalk = async (runtime: Ro<TestRuntime>): Promise<SeededWalk> => {
  const root: string = await runtime.createTempRoot('fs-walk-');
  const dir: string = path.join(root, 'dir');
  await runtime.fs.mkdir(path.join(dir, 'sub'), { recursive: true });
  await runtime.fs.writeFile(path.join(dir, 'a'), 'a');
  await runtime.fs.writeFile(path.join(dir, '.hidden'), 'h');
  await runtime.fs.writeFile(path.join(
    dir,
    'sub',
    'deep',
  ), 'd');
  return { dir };
};

const seedLinks = async (runtime: Ro<TestRuntime>): Promise<SeededWalk> => {
  const root: string = await runtime.createTempRoot('fs-walk-links-');
  const dir: string = path.join(root, 'dir');
  const target: string = path.join(root, 'target');
  await runtime.fs.mkdir(dir);
  await runtime.fs.mkdir(target);
  await runtime.fs.writeFile(path.join(target, 'inside'), 'x');
  await runtime.fs.symlink(target, path.join(dir, 'link'));
  await runtime.fs.symlink(path.join(root, 'missing'), path.join(dir, 'dangling'));
  return { dir };
};

const withWalk = async function withWalk(
  seed: (seedRuntime: Ro<TestRuntime>) => Promise<SeededWalk>,
  run: (walker: Ro<DefaultTreeWalker>, dir: string) => Promise<void>,
): Promise<void> {
  const runtime = new TestRuntime();
  try {
    const { dir } = await seed(runtime);
    await run(makeWalker(runtime), dir);
  } finally {
    await runtime.dispose();
  }
};

it('walks recursively with hidden, maxDepth, and recursion controls', async (): Promise<void> => {
  await withWalk(seedWalk, async (walker: Ro<DefaultTreeWalker>, dir: string): Promise<void> => {
    const recursive = await walker.walkAll(dir);
    expect(namesOf(recursive)).toEqual(expect.arrayContaining([
      'a',
      'sub',
      'deep',
    ]));
    expect(namesOf(recursive)).not.toContain('.hidden');
    expect(namesOf(recursive).indexOf('sub')).toBeLessThan(namesOf(recursive).indexOf('deep'));
    expect(namesOf(await walker.walkAll(dir, { includeHidden: true, recursive: true }))).toContain('.hidden');
    expect(namesOf(await walker.walkAll(dir, { maxDepth: ONE, recursive: true }))).toEqual(
      expect.arrayContaining(['a', 'sub']),
    );
    expect(namesOf(await walker.walkAll(dir, { includeHidden: true, recursive: false }))).not.toContain('deep');
  });
});

it('follows symlinks when requested and skips missing targets', async (): Promise<void> => {
  await withWalk(seedLinks, async (walker: Ro<DefaultTreeWalker>, dir: string): Promise<void> => {
    const followed = await walker.walkAll(dir, { followSymlinks: true, recursive: true });
    expect(namesOf(followed)).toContain('inside');
    expect(namesOf(followed)).not.toContain('dangling');
    const plain = await walker.walkAll(dir, { recursive: true });
    expect(namesOf(plain)).toContain('dangling');
    expect(namesOf(plain)).not.toContain('inside');
  });
});

it('honors active and aborted signals with bounded concurrency', async (): Promise<void> => {
  await withWalk(seedWalk, async (walker: Ro<DefaultTreeWalker>, dir: string): Promise<void> => {
    const active = new AbortController();
    const entries = await walker.walkAll(dir, {
      concurrency: ONE,
      recursive: true,
      signal: active.signal,
    });
    expect(entries).not.toHaveLength(ZERO);
    await expect(walker.walkAll(dir, { signal: AbortSignal.abort() }))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('maps readdir and stat failures to stable fs errors', async (): Promise<void> => {
  const runtime = new TestRuntime();
  try {
    const root: string = await runtime.createTempRoot('fs-walk-errors-');
    const loop: string = path.join(root, 'loop');
    await runtime.fs.symlink(loop, loop);
    const walker = makeWalker(runtime);
    await expect(walker.walkAll(path.join(root, 'missing'))).rejects.toMatchObject({ code: 'not-found' });
    await expect(walker.walkAll(root, { followSymlinks: true })).rejects.toMatchObject({ code: 'access' });
  } finally {
    await runtime.dispose();
  }
});
