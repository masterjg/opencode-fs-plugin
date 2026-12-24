import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  recordOf,
  stringOf,
} from '../values.js';
import { makeOutside } from '../helpers.js';
import type { PreparedTarget } from './command-relay-support-violation-model.js';
import { runtimeRoots } from '../setup-runtime.js';

const preparedTarget = function preparedTarget(directory: string, target: string): PreparedTarget {
  return { directory, target };
};

const outsideDir = async function outsideDir(): Promise<string> {
  const { dir }: { dir: string } = await makeOutside();
  runtimeRoots().push(dir);
  return dir;
};

const withOutside = async function withOutside(
  writeFile: (directory: string) => Promise<string>,
): Promise<PreparedTarget> {
  const dir: string = await outsideDir();
  const target: string = await writeFile(dir);
  return preparedTarget(dir, target);
};

const delayed = async function delayed(target: Readonly<PreparedTarget>): Promise<PreparedTarget> {
  await Promise.resolve();
  return { ...target };
};

const fixedPrepare = async function fixedPrepare(kind: string): Promise<PreparedTarget> {
  if (kind === 'private') {
    return await delayed({ target: '/home/marius/private.example' });
  }
  if (kind === 'root') {
    return await delayed({ target: `/oc-fs-command-missing-${process.pid}/file.txt` });
  }
  throw new TypeError(`unknown prepare: ${kind}`);
};

const writeTarget = async function writeTarget(dir: string, name: string): Promise<string> {
  const file: string = path.join(dir, name);
  await fs.writeFile(file, 'x');
  return file;
};

const localWriters: Readonly<Record<string, (dir: string) => Promise<string>>> = {
  dangling: async (dir: string): Promise<string> => {
    const link: string = path.join(dir, 'dangling');
    await fs.symlink('missing-target', link);
    return link;
  },
  granted: async (dir: string): Promise<string> => await writeTarget(dir, 'granted.txt'),
  missing: async (dir: string): Promise<string> => await Promise.resolve(path.join(
    dir,
    'missing',
    'nested',
    'file.txt',
  )),
  secret: async (dir: string): Promise<string> => await Promise.resolve(path.join(dir, 'secret.txt')),
  two: async (dir: string): Promise<string> => {
    const first: string = await writeTarget(dir, 'first.txt');
    await writeTarget(dir, 'second.txt');
    return first;
  },
};

const localPrepare = async (kind: string): Promise<PreparedTarget> => {
  const writer = localWriters[kind];
  if (typeof writer === 'undefined') {
    throw new TypeError(`unknown prepare: ${kind}`);
  }
  return await withOutside(writer);
};

/** Prepares one scenario target from its decoded prepare descriptor. */
export const prepareOf = async function prepareOf(value: unknown): Promise<PreparedTarget> {
  const spec: Record<string, unknown> = recordOf(value, 'prepare');
  const kind: string = stringOf(spec.kind, 'kind');
  return kind === 'private' || kind === 'root' ? await fixedPrepare(kind) : await localPrepare(kind);
};
