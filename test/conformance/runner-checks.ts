import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { assertOutcome, assertRequests } from './runner-outcome.js';
import type {
  ConformanceCase,
  ConformanceResult,
  FileExpectation,
} from './types.js';
import { CHECKS } from './checks.js';
import type { ConformanceSession } from './harness.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_512 } from '../../src/core/numbers.js';
import type { Stats } from 'node:fs';

type Case = DeepReadonly<ConformanceCase>;

type Lookup = Readonly<{ expected: boolean; full: string }> & Readonly<{ file: string; label: string }>;

type Session = DeepReadonly<ConformanceSession>;

/** Reads stats, treating an expected-missing path as absent. */
const lstatOptional = async function lstatOptional(lookup: Lookup): Promise<Stats | undefined> {
  const {
    expected,
    file,
    full,
    label,
  } = lookup;
  try {
    return await fs.lstat(full);
  } catch (error: unknown) {
    if (!expected) {
      return NO_VALUE;
    }
    throw new Error(`${label}: missing ${file}`, { cause: error });
  }
};

const checkFileFields = async (file: FileExpectation, stats: DeepReadonly<Stats>, full: string): Promise<void> => {
  if (file.directory !== NO_VALUE) {
    expect(stats.isDirectory()).toBe(file.directory);
  }
  if (file.mode !== NO_VALUE) {
    expect(stats.mode % NUMBER_512).toBe(file.mode);
  }
  if (file.symlink !== NO_VALUE) {
    expect(await fs.readlink(full)).toBe(file.symlink);
  }
  if (file.content !== NO_VALUE) {
    expect(await fs.readFile(full, 'utf8')).toBe(file.content);
  }
};

/** Checks one expected file artifact beneath the session root. */
const checkFile = async (file: FileExpectation, root: string, label: string): Promise<void> => {
  const full: string = path.join(root, file.path);
  const expected: boolean = file.exists ?? true;
  const stats: Stats | undefined = await lstatOptional({
    expected,
    file: file.path,
    full,
    label,
  });
  if (stats === NO_VALUE) {
    return;
  }
  if (!expected) {
    throw new Error(`${label}: unexpected ${file.path}`);
  }
  await checkFileFields(
    file,
    stats,
    full,
  );
};

/** Executes one conformance case and applies all of its expectations. */
type RunSession = Session;

export const runOne = async function runOne(item: Case, session: RunSession): Promise<void> {
  const result: ConformanceResult = await session.run(item);
  await assertOutcome({
    item,
    label: item.name,
    result,
  });
  assertRequests({ item, result });
  await eachSequential(item.expect?.files ?? [], async (file): Promise<void> => {
    await checkFile(
      file,
      session.root,
      item.name,
    );
  });
  if (item.check !== NO_VALUE) {
    const check = CHECKS[item.check];
    if (check === NO_VALUE) {
      throw new Error(`unknown conformance check: ${item.check}`);
    }
    await check(
      result,
      { root: session.root },
      item.input,
    );
  }
};
