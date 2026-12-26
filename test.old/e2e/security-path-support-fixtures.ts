import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { buildNamedRuns, requireAt } from './fs-mutation-support-json.js';
import { makeRoot, makeSandbox } from '../helpers.js';
import { NUMBER_512, ZERO } from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NUMBER_416 } from '../numbers.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import type { Stats } from 'node:fs';

/** Shared sandbox fixture with an external tree. */
export type Fixture = {
  readonly external: string;
  readonly root: string;
  readonly tree: string;
} & {
  readonly outside: string;
  readonly sb: Sandbox;
};

export type FixtureView = DeepReadonly<Fixture>;
export type MutationRun = (fixture: FixtureView) => Promise<void>;
export type MutationCase = readonly [string, MutationRun];
export type Task = Promise<void>;
export type Before = DeepReadonly<Stats>;

/** Returns the process owner id or zero when unavailable. */
export const currentUid = (): number => process.getuid?.() ?? ZERO;
type StatField = 'size' | 'mode' | 'uid' | 'gid' | 'atimeMs' | 'mtimeMs';

/** Creates a sandbox and an outside tree with a fixture file. */
export const setup = async function setup(prefix: string = 'fs-sec'): Promise<Fixture> {
  const outside: string = await makeRoot(`${prefix}-outside-`);
  const { root, sb } = await makeSandbox(`${prefix}-root-`);
  runtimeRoots().push(outside);
  const external: string = path.join(outside, 'target.txt');
  await fs.writeFile(external, 'external');
  await fs.chmod(external, NUMBER_416);
  const tree: string = path.join(outside, 'tree');
  await fs.mkdir(path.join(tree, 'sub'), { recursive: true });
  await fs.writeFile(path.join(tree, 'sub/file'), 'x');
  return {
    external,
    outside,
    root,
    sb,
    tree,
  };
};

/** Creates a symlink inside the sandbox root. */
export const linkAt = async (
  fixture: FixtureView,
  name: string,
  target: string = fixture.external,
): Promise<void> => {
  await fs.symlink(target, path.join(fixture.root, name));
};

/** Creates a symlink for a name and target pair. */
export const linkTo = async (
  fixture: FixtureView,
  [name, target]: readonly [string, string],
): Promise<void> => await linkAt(
  fixture,
  name,
  target,
);

/** Creates a root-local tree that also contains an external symlink. */
export const makeTraversalTree = async (fixture: FixtureView): Promise<string> => {
  const root: string = fixture.root;
  const external: string = fixture.external;
  const tree: string = path.join(root, 'tree');
  await fs.mkdir(tree);
  await fs.writeFile(path.join(tree, 'file'), 'x');
  await fs.symlink(external, path.join(tree, 'external-link'));
  return tree;
};

/** Reads a permission-masked file mode. */
export const modeOf = async function modeOf(target: string): Promise<number> {
  const stats: Stats = await fs.stat(target);
  return stats.mode % NUMBER_512;
};

/** Reads a file's modification time as an ISO string. */
export const isoMtime = async function isoMtime(target: string): Promise<string> {
  const stats: Stats = await fs.lstat(target);
  return stats.mtime.toISOString();
};

/** Asserts that a path is a symbolic link. */
export const expectSymlink = async function expectSymlink(
  target: string,
): Promise<void> {
  const entry: Stats = await fs.lstat(target);
  expect(entry.isSymbolicLink()).toBe(true);
};

/** Asserts a permission-masked file mode. */
export const expectMode: (target: string, expected: number) => Promise<void> = async (
  target,
  expected,
): Promise<void> => {
  const stats: Stats = await fs.stat(target);
  expect(stats.mode % NUMBER_512).toBe(expected);
};

/** Asserts the owner uid of a path. */
export const expectUid = async function expectUid(
  target: string,
  expected: number,
): Promise<void> {
  const actual: number = (await fs.lstat(target)).uid;
  expect(actual).toBe(expected);
};

/** Asserts the byte size of a path. */
export const expectSize = async (
  ...args: readonly [string, number]
): Promise<void> => {
  const [target, expected] = args;
  expect((await fs.stat(target)).size).toBe(expected);
};

/** Asserts that listed fields still match an earlier lstat. */
export const expectUnchanged = async (
  target: string,
  details: readonly [Before, readonly StatField[]],
): Promise<void> => {
  const [before, fields] = details;
  const now: Stats = await fs.lstat(target);
  for (const field of fields) {
    expect(now[field]).toBe(before[field]);
  }
};

/** Runs one mutation case against a fresh fixture. */
export const withFixture = async (run: MutationRun): Promise<void> => {
  await run(await setup());
};

/** Decodes a mutation case table with its run implementations. */
export const decodeMutationCases: (
  data: unknown,
  runs: readonly MutationRun[],
) => readonly MutationCase[] = (data, runs) => buildNamedRuns(data, 'mutation').map((row): MutationCase => [
  row.name,
  requireAt(
    runs,
    row.run,
    'mutation run',
  ),
]);
