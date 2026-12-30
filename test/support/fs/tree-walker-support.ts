import * as path from 'node:path';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

interface SeededWalk {
  readonly dir: string;
}

interface WalkErrors {
  readonly missing: string;
  readonly root: string;
}

/**
 * Creates the walker.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const makeWalker = (runtime: Ro<TestRuntime>): ConcurrentTreeWalker => new ConcurrentTreeWalker(
  runtime,
  new ErrnoErrorNormalizer(),
  new EnvironmentConcurrencyResolver(runtime),
);

/**
 * Handles the names of operation.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const namesOf = (entries: Ro<readonly WalkEntry[]>): string[] => entries.map(
  (entry: Ro<WalkEntry>): string => entry.name,
);

/**
 * Handles the seed walk operation.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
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

/**
 * Handles the seed links operation.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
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

/**
 * Handles the with walk operation.
 *
 * @param seed The seed input.
 * @param run The run input.
 */
const withWalk = async function withWalk(
  seed: (runtime: Ro<TestRuntime>) => Promise<SeededWalk>,
  run: (walker: Ro<ConcurrentTreeWalker>, dir: string) => Promise<void>,
): Promise<void> {
  await withTestRuntime(async (runtime: Ro<TestRuntime>): Promise<void> => {
    const { dir } = await seed(runtime);
    await run(makeWalker(runtime), dir);
  });
};

/**
 * Handles the with walk errors operation.
 *
 * @param run The run input.
 */
const withWalkErrors = async function withWalkErrors(
  run: (walker: Ro<ConcurrentTreeWalker>, fixture: Ro<WalkErrors>) => Promise<void>,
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

/**
 * Shared tree walker test fixtures.
 */
export const treeWalkerSupport = {
  namesOf,
  seedLinks,
  seedWalk,
  withWalk,
  withWalkErrors,
};
