import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0o1000,
  magic1,
  magic2,
  magic36,
  magic8,
  magic80,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import { eachSequential } from '../../src/core/sequential.js';
import { makeRoot } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';

/** Fixture context with a sandbox root and an outside directory. */
export interface MutationContext extends CaseContext {
  readonly outside: string;
}

/** A fixture entry: file content, a directory, or a link to another entry. */
export type FixtureValue = string | null | { readonly symlink: string } | { readonly hardlink: string };

/**
 * Returns the outside directory paired with a sandbox root.
 *
 * @param root - Sandbox root.
 * @returns The sibling outside path.
 */
export const outsideOf = (root: string): string => `${root}-outside`;

/**
 * Creates a sandbox and a directory outside it.
 *
 * @returns The fixture context.
 */
export const setup = async (): Promise<MutationContext> => {
  const root: string = await makeRoot();
  const outside: string = outsideOf(root);
  runtimeRoots().push(root, outside);
  await fs.mkdir(outside);
  return {
    outside,
    root,
    sb: await Sandbox.create(root),
  };
};

/**
 * Builds a per-process unique fixture name.
 *
 * @param label - Name prefix.
 * @returns The unique fixture name.
 */
export const unique = (label: string): string => `${label}-${process.pid}-${Math.random().toString(magic36)
  .slice(magic2)}`;

/**
 * Creates fixture entries below a root.
 *
 * @param root - Sandbox root.
 * @param entries - Fixture entries by relative path.
 * @returns Resolves after entries are created.
 */
export const seed = async (root: string, entries: Readonly<Record<string, FixtureValue>>): Promise<void> => {
  const pairs: [string, FixtureValue][] = Object.entries(entries);
  await eachSequential(pairs, async ([name, value]): Promise<void> => {
    const target: string = path.join(root, name);
    if (value === null) {
      await fs.mkdir(target, { recursive: true });
    } else if (typeof value === 'string') {
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, value);
    }
  });
  await eachSequential(pairs, async ([name, value]): Promise<void> => {
    if (value === null || typeof value === 'string') {
      return;
    }
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    if ('symlink' in value) {
      await fs.symlink(value.symlink, target);
    } else {
      await fs.link(path.join(root, value.hardlink), target);
    }
  });
};

/**
 * Reads a file below a directory.
 *
 * @param root - Parent directory.
 * @param name - Relative file name.
 * @returns The UTF-8 content.
 */
export const read = async (
  root: string,
  name: string,
): Promise<string> => await fs.readFile(path.join(root, name), 'utf8');

/**
 * Classifies a path below a root by its link status.
 *
 * @param root - Parent directory.
 * @param name - Relative name.
 * @returns The entry kind.
 */
export const kindOf = async function kindOf(root: string, name: string): Promise<'file' | 'symlink' | 'other'> {
  const stats = await fs.lstat(path.join(root, name));
  if (stats.isFile()) {
    return 'file';
  }
  return stats.isSymbolicLink() ? 'symlink' : 'other';
};

/**
 * Returns the permission bits of a path below a root.
 *
 * @param root - Parent directory.
 * @param name - Relative name.
 * @returns The low nine permission bits.
 */
export const modeOf = async (root: string, name: string): Promise<number> => {
  const stats = await fs.stat(path.join(root, name));
  return stats.mode % magic0o1000;
};

/**
 * Returns the integer indices from zero to count minus one.
 *
 * @param count - Number of indices.
 * @returns Ascending indices.
 */
export const range = (count: number): number[] => [...Array.from({ length: count }).keys()];

/**
 * Lists subdirectories created below one branch.
 *
 * @param branch - Parent branch directory.
 * @returns The subdirectory paths.
 */
const branchSubdirectories = (
  branch: string,
): string[] => range(magic8).map((index: number): string => path.join(branch, `s${index}`));

/**
 * Builds a branching synthetic tree and returns its entry count.
 *
 * @param root - Sandbox root.
 * @returns The total entry count including the tree directory.
 */
export const makeSyntheticTree = async (root: string): Promise<number> => {
  const source: string = path.join(root, 'tree');
  const branches: string[] = range(magic8).map((index: number): string => path.join(source, `d${index}`));
  const subdirectories: string[] = branches.flatMap(branchSubdirectories);
  await Promise.all(
    subdirectories.map(async (directory: string): Promise<void> => {
      await fs.mkdir(directory, { recursive: true });
    }),
  );
  await eachSequential(subdirectories, async (directory: string): Promise<void> => {
    const writes: Promise<void>[] = range(magic80).map(async (index: number): Promise<void> => {
      await fs.writeFile(path.join(directory, `f${index}`), 'x');
    });
    await Promise.all(writes);
  });
  const branchEntries: number = magic8 * magic8;
  const fileEntries: number = branchEntries * magic80;
  return magic1 + magic8 + branchEntries + fileEntries;
};
