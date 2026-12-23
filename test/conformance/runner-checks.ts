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
import { magic0o1000 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Stats } from 'node:fs';

/** Reads stats, treating an expected-missing path as absent. */
const lstatOptional = async function lstatOptional(
  full: string,
  expected: boolean,
  label: string,
  filePath: string,
): Promise<Stats | undefined> {
  return await fs.lstat(full).catch((error: unknown): Stats | undefined => {
    if (!expected) {
      return NO_VALUE;
    }
    throw new Error(`${label}: missing ${filePath}`, { cause: error });
  });
};

/** Checks the expected directory marker and mode bits for one file. */
const assertMetadata = ({
  file,
  stats,
}: Readonly<{ file: DeepReadonly<FileExpectation>; stats: DeepReadonly<Stats> }>): void => {
  if (file.directory !== NO_VALUE) {
    expect(stats.isDirectory()).toBe(file.directory);
  }
  if (file.mode !== NO_VALUE) {
    expect(stats.mode % magic0o1000).toBe(file.mode);
  }
};

/** Checks symlink target and stored file content. */
const assertContent = async (file: DeepReadonly<FileExpectation>, full: string): Promise<void> => {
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
  const stats: Stats | undefined = await lstatOptional(
    full,
    expected,
    label,
    file.path,
  );
  if (stats === NO_VALUE) {
    return;
  }
  if (!expected) {
    throw new Error(`${label}: unexpected ${file.path}`);
  }
  assertMetadata({ file, stats });
  await assertContent(file, full);
};

/** Asserts the expected file artifacts of one case. */
const assertFiles = async function assertFiles(
  item: DeepReadonly<ConformanceCase>,
  session: DeepReadonly<ConformanceSession>,
): Promise<void> {
  await eachSequential(item.expect?.files ?? [], async (file): Promise<void> => {
    await checkFile(
      file,
      session.root,
      item.name,
    );
  });
};

/** Executes one conformance case and applies all of its expectations. */
export const runOne = async function runOne(
  item: DeepReadonly<ConformanceCase>,
  session: DeepReadonly<ConformanceSession>,
): Promise<void> {
  const result: ConformanceResult = await session.run(item);
  await assertOutcome(
    item,
    result,
    item.name,
  );
  assertRequests({ item, result });
  await assertFiles(item, session);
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
