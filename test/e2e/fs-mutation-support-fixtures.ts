import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  EIGHT,
  NUMBER_512,
  NUMBER_80,
  ONE,
  TWO,
} from '../../src/core/numbers.js';
import type { BeforeHook } from '../case-builder.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { makeRoot } from '../helpers.js';
import { NUMBER_36 } from '../numbers.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';
import type { Stats } from 'node:fs';

/** Fixture context with a sandbox root and an outside directory. */
export interface MutationContext extends CaseContext {
  readonly outside: string;
}

/** A fixture entry: file content, a directory, or a link to another entry. */
export type FixtureValue = string | null | { readonly symlink: string } | { readonly hardlink: string };

/** Runs one mutation check against a fresh fixture context. */
export type MutationRun = (context: DeepReadonly<MutationContext>) => Promise<void> | void;

/** Returns the outside directory paired with a sandbox root. */
export const outsideOf = function outsideOf(root: string): string {
  return `${root}-outside`;
};

/** Creates a sandbox and a directory outside it. */
export const setup = async (prefix: string = `fs-mutation-${process.pid}`): Promise<MutationContext> => {
  const pending: Promise<string> = makeRoot(prefix);
  const root: string = await pending;
  const outside: string = outsideOf(root);
  runtimeRoots().push(root, outside);
  await fs.mkdir(outside);
  const sb: Sandbox = await Sandbox.create(root);
  return {
    outside,
    root,
    sb,
  };
};

/** Builds a per-process unique fixture name. */
export const unique = (label: string): string => `${label}-${process.pid}-${Math.random().toString(NUMBER_36)
  .slice(TWO)}`;

/** Creates fixture entries below a root. */
export const seed = async function seed(root: string, entries: Readonly<Record<string, FixtureValue>>): Promise<void> {
  const pairs: [string, FixtureValue][] = Object.entries(entries);
  await eachSequential(pairs, async ([name, value]: readonly [string, FixtureValue]): Promise<void> => {
    const target: string = path.join(root, name);
    if (typeof value === 'string') {
      const parent: string = path.dirname(target);
      await fs.mkdir(parent, { recursive: true });
      await fs.writeFile(target, value);
    } else if (value === null) {
      await fs.mkdir(target, { recursive: true });
    }
  });
  await eachSequential(pairs, async ([name, value]: readonly [string, FixtureValue]): Promise<void> => {
    if (typeof value === 'string' || value === null) {
      return;
    }
    const target: string = path.join(root, name);
    const parent: string = path.dirname(target);
    await fs.mkdir(parent, { recursive: true });
    if ('symlink' in value) {
      await fs.symlink(value.symlink, target);
    } else {
      await fs.link(path.join(root, value.hardlink), target);
    }
  });
};

/** Writes fixture entries below the sandbox root before a case runs. */
export const seeded = (entries: Readonly<Record<string, FixtureValue>>): BeforeHook => async (
  context: DeepReadonly<CaseContext>,
): Promise<void> => await seed(context.root, entries);

/** Reads a file below a directory. */
export const read = async (root: string, name: string): Promise<string> => {
  const target: string = path.join(root, name);
  return await fs.readFile(target, 'utf8');
};

/** Classifies a path below a root by its link status. */
export const kindOf: (root: string, name: string) => Promise<'file' | 'symlink' | 'other'> = async (
  root,
  name,
): Promise<'file' | 'symlink' | 'other'> => {
  const stats: Stats = await fs.lstat(path.join(root, name));
  if (stats.isFile()) {
    return 'file';
  }
  return stats.isSymbolicLink() ? 'symlink' : 'other';
};

/** Returns the permission bits of a path below a root. */
export const modeOf = async function modeOf(root: string, name: string): Promise<number> {
  const stats: Stats = await fs.stat(path.join(root, name));
  return stats.mode % NUMBER_512;
};

/** Returns the integer indices from zero to count minus one. */
export const range = (count: number): number[] => [...Array.from({ length: count }).keys()];

/** Lists subdirectories created below one branch. */
const branchSubdirectories = (branch: string): string[] => {
  const indices: number[] = range(EIGHT);
  return indices.map((index: number): string => path.join(branch, `s${index}`));
};

/** Builds a branching synthetic tree and returns its entry count. */
export const makeSyntheticTree = async (root: string): Promise<number> => {
  const source: string = path.join(root, 'tree');
  const branches: string[] = range(EIGHT).map(
    (index: number): string => path.join(source, `d${index}`),
  );
  const subdirectories: string[] = branches.flatMap(branchSubdirectories);
  await Promise.all(subdirectories.map(async (directory: string): Promise<void> => {
    await fs.mkdir(directory, { recursive: true });
  }));
  await eachSequential(subdirectories, async (directory: string): Promise<void> => {
    const files: Promise<void>[] = range(NUMBER_80).map(async (index: number): Promise<void> => {
      await fs.writeFile(path.join(directory, `f${index}`), 'x');
    });
    await Promise.all(files);
  });
  const branchEntries: number = EIGHT * EIGHT;
  const fileEntries: number = branchEntries * NUMBER_80;
  return ONE + EIGHT + branchEntries + fileEntries;
};
