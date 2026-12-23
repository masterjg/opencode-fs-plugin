import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { magic0o1000, magic0o640 } from '../magic-numbers.js';
import { makeRoot, makeSandbox } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import type { Stats } from 'node:fs';

export type Fixture = Readonly<{
  external: string;
  outside: string;
  root: string;
  sb: Sandbox;
  tree: string;
}>;

export type MutationRun = (fixture: DeepReadonly<Fixture>) => Promise<void>;

export type MutationCase = readonly [name: string, run: MutationRun];

type StatField = 'size' | 'mode' | 'uid' | 'gid' | 'atimeMs' | 'mtimeMs';

type LinkTarget = (
  fixture: DeepReadonly<Fixture>,
  name: string,
  target?: string,
) => Promise<void>;

/**
 * Creates a sandbox and an outside tree with a fixture file.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The fixture.
 */
export const setup = async function setup(prefix: string = 'fs-sec'): Promise<Fixture> {
  const outside: string = await makeRoot(`${prefix}-outside-`);
  const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox(`${prefix}-root-`);
  runtimeRoots().push(outside);
  const external: string = path.join(outside, 'target.txt');
  await fs.writeFile(external, 'external');
  await fs.chmod(external, magic0o640);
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

/**
 * Creates a symlink inside the sandbox root.
 *
 * @param fixture - Test fixture.
 * @param name - Link path relative to the root.
 * @param target - Link target, external by default.
 */
export const linkAt: LinkTarget = async (
  fixture: DeepReadonly<Fixture>,
  name: string,
  target: string = fixture.external,
): Promise<void> => await fs.symlink(target, path.join(fixture.root, name));

/**
 * Creates a root-local tree that also contains an external symlink.
 *
 * @param fixture - Test fixture.
 * @returns The absolute tree path.
 */
export const makeTraversalTree = async function makeTraversalTree({
  root,
  external,
}: DeepReadonly<Fixture>): Promise<string> {
  const tree: string = path.join(root, 'tree');
  await fs.mkdir(tree);
  await fs.writeFile(path.join(tree, 'file'), 'x');
  await fs.symlink(external, path.join(tree, 'external-link'));
  return tree;
};

/**
 * Reads a permission-masked file mode.
 *
 * @param target - Path to inspect.
 * @returns The mode bits.
 */
export const modeOf = async (target: string): Promise<number> => (await fs.stat(target)).mode % magic0o1000;

/**
 * Reads a file's modification time as an ISO string.
 *
 * @param target - Path to inspect.
 * @returns The ISO timestamp.
 */
export const isoMtime = async function isoMtime(target: string): Promise<string> {
  return (await fs.lstat(target)).mtime.toISOString();
};

/**
 * Asserts that listed fields still match an earlier lstat.
 *
 * @param target - Path to inspect.
 * @param before - Earlier lstat snapshot.
 * @param fields - Fields that must be unchanged.
 */
export const expectUnchanged = async function expectUnchanged(
  target: string,
  before: DeepReadonly<Stats>,
  fields: readonly StatField[],
): Promise<void> {
  const now: Stats = await fs.lstat(target);
  for (const field of fields) {
    expect(now[field]).toBe(before[field]);
  }
};

/**
 * Runs one mutation case against a fresh fixture.
 *
 * @param run - Case body.
 */
export const withFixture = async function withFixture(run: MutationRun): Promise<void> {
  await run(await setup());
};
