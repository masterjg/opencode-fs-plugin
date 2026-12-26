import * as path from 'node:path';
import { DefaultErrorNormalizer } from '@/core/support/errors/default-error-normalizer.js';
import { DefaultTreeWalker } from '@/core/fs/traversal/default-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

/** Fixture containing the directory to walk. */
export interface SeededWalk {
  readonly dir: string;
}

/** Fixture for tree walker error cases. */
export interface WalkErrors {
  readonly missing: string;
  readonly root: string;
}

/** Builds a walker backed by a test runtime. */
export const makeWalker = (runtime: Ro<TestRuntime>): DefaultTreeWalker => new DefaultTreeWalker(
  runtime,
  new DefaultErrorNormalizer(),
  new EnvironmentConcurrencyResolver(runtime),
);

/** Extracts entry names from walk results in order. */
export const namesOf = (entries: Ro<readonly WalkEntry[]>): string[] => entries.map(
  (entry: Ro<WalkEntry>): string => entry.name,
);

/** Seeds a small nested tree with hidden and deep entries. */
export const seedWalk = async (runtime: Ro<TestRuntime>): Promise<SeededWalk> => {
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

/** Seeds a tree with a directory symlink and a dangling symlink. */
export const seedLinks = async (runtime: Ro<TestRuntime>): Promise<SeededWalk> => {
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

/** Runs a tree walker test with a seeded fixture and isolated runtime. */
export const withWalk = async function withWalk(
  seed: (runtime: Ro<TestRuntime>) => Promise<SeededWalk>,
  run: (walker: Ro<DefaultTreeWalker>, dir: string) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime: Ro<TestRuntime>): Promise<void> => {
    const { dir } = await seed(runtime);
    await run(makeWalker(runtime), dir);
  });
};

/** Runs a tree walker test against a loop symlink and missing target path. */
export const withWalkErrors = async function withWalkErrors(
  run: (walker: Ro<DefaultTreeWalker>, fixture: Ro<WalkErrors>) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime: Ro<TestRuntime>): Promise<void> => {
    const root: string = await runtime.createTempRoot('fs-walk-errors-');
    const loop: string = path.join(root, 'loop');
    await runtime.fs.symlink(loop, loop);
    await run(makeWalker(runtime), {
      missing: path.join(root, 'missing'),
      root,
    });
  });
};
