import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { BeforeHook } from '../case-builder.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { makeSandbox } from '../helpers.js';
import { runtimeEnv } from '../setup-runtime.js';

export interface FixtureLink {
  readonly absoluteSymlink?: string;
  readonly hardlink?: string;
  readonly symlink?: string;
}
export type FixtureValue = string | Buffer | FixtureLink | null;
export type FixtureEntries = Readonly<Record<string, string | Buffer | FixtureLink | null>>;
type FileMap = Readonly<Record<string, string>>;
type EntriesView = DeepReadonly<FixtureEntries>;

const entryPairs = (entries: EntriesView): [string, FixtureValue][] => Object.entries(entries);

const isFileEntry = (
  value: DeepReadonly<FixtureValue>,
): value is DeepReadonly<string | Buffer> => typeof value === 'string' || Buffer.isBuffer(value);
const rankOf = (value: DeepReadonly<FixtureValue>): number => {
  if (value === null) {
    return ZERO;
  }
  return isFileEntry(value) ? ONE : TWO;
};

const createLink = async (root: string, name: string, entry: FixtureLink): Promise<void> => {
  const target: string = path.join(root, name);
  if (typeof entry.symlink === 'string') {
    await fs.symlink(entry.symlink, target);
  } else if (typeof entry.hardlink === 'string') {
    await fs.link(path.join(root, entry.hardlink), target);
  } else if (typeof entry.absoluteSymlink === 'string') {
    await fs.symlink(path.join(root, entry.absoluteSymlink), target);
  }
};

const writeFiles = async (root: string, files: FileMap): Promise<void> => {
  await Promise.all(Object.entries(files).map(async ([name, content]: readonly [string, string]): Promise<void> => {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), content);
  }));
};

export const applyFixture = async function applyFixture(root: string, entries: EntriesView): Promise<void> {
  const records = entryPairs(entries);
  const ordered: [string, FixtureValue][] = [...records].sort(
    (
      [, left]: DeepReadonly<readonly [string, FixtureValue]>,
      [, right]: DeepReadonly<readonly [string, FixtureValue]>,
    ): number => rankOf(left) - rankOf(right),
  );
  await eachSequential(ordered, async ([name, value]): Promise<void> => {
    if (value === null) {
      await fs.mkdir(path.join(root, name), { recursive: true });
    } else if (isFileEntry(value)) {
      await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
      await fs.writeFile(path.join(root, name), value);
    } else {
      await createLink(
        root,
        name,
        value,
      );
    }
  });
};

export const emptySetup = async function emptySetup(): Promise<CaseContext> {
  return await makeSandbox();
};

export const makeFixture = async function makeFixture(files: FileMap, step?: BeforeHook): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox();
  await writeFiles(context.root, files);
  if (typeof step === 'function') {
    await step(context);
  }
  return context;
};

export const makeEntries = async function makeEntries(name: string, items: EntriesView): Promise<CaseContext> {
  const context = await makeSandbox(name);
  await applyFixture(context.root, items);
  return context;
};

export const beforeMkdir = (name: string): BeforeHook => async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.mkdir(path.join(root, name));
};

type NumericEntry = DeepReadonly<readonly [string, number]>;
export const chmodAt = async (root: string, [name, mode]: NumericEntry): Promise<void> => {
  await fs.chmod(path.join(root, name), mode);
};

export const useDataHome = function useDataHome(root: string): void {
  runtimeEnv().XDG_DATA_HOME = path.join(root, 'data');
};

export const markFuture = async (root: string, [name, delayMs]: NumericEntry): Promise<void> => {
  const future = new Date(Date.now() + delayMs);
  await fs.utimes(
    path.join(root, name),
    new Date(),
    future,
  );
};
