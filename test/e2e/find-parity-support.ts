import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CaseContext, CaseExpectation } from '../cases.js';
import { SIXTEEN, ZERO } from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { fixtureFromData } from './misc-json-fixture.js';
import type { RunSpecResult } from '../helpers.js';
import type { StatsFs } from 'node:fs';
import { withProperty } from '../values.js';

export type Check = NonNullable<CaseExpectation['check']>;

export interface Owner {
  readonly gid: number;
  readonly name: string;
  readonly uid: number;
}

const OWNER: Owner = {
  ...{ gid: process.getgid?.() ?? ZERO, name: os.userInfo().username },
  ...{ uid: process.getuid?.() ?? ZERO },
};

export const OWNER_INFO: Owner = OWNER;

const FS_STATS: StatsFs = await fs.statfs(os.tmpdir());
const FS_TYPES: readonly string[] = '1481003842 16914836 2035054128 2435016766 61267'.split(' ');
const FS_LABELS: readonly string[] = 'xfs tmpfs overlay btrfs ext4'.split(' ');
const FS_NAMES: ReadonlyMap<string, string> = new Map(
  FS_TYPES.map((key: string, index: number): [string, string] => [key, FS_LABELS[index] ?? '']),
);

export const FS_TYPE: string = FS_NAMES.get(String(FS_STATS.type)) ?? `0x${FS_STATS.type.toString(SIXTEEN)}`;

export const PRINTF_FORMAT: string = '%p|%f|%h|%P|%s|%m|%M|%u|%U|%g|%G|%y|%Y|%i|%n|%d|%l|%b'
  + '|%k|%D|%F|%a|%A|%c|%C|%t|%T|%%|%Q|%T@|%A@|%C@|\\t|\\0|\\\\|\\q|%';

export const seedFile = async (
  context: DeepReadonly<CaseContext>,
  entry: readonly [string, string],
): Promise<void> => {
  const [name, content] = entry;
  await fs.writeFile(path.join(context.root, name), content);
};

const FIXTURE_ENTRIES: unknown = {
  ...withProperty('a.txt', 'alpha'),
  ...withProperty('b.log', 'beta'),
  ...withProperty('sub/c.txt', 'gamma'),
  hard: { hardlink: 'a.txt' },
  link: { symlink: 'a.txt' },
};
export const setup = async (): Promise<CaseContext> => await fixtureFromData('fs-find-parity-', FIXTURE_ENTRIES);

export const lines = (result: DeepReadonly<RunSpecResult<unknown>>): string[] => {
  const output: string = result.result.stdout.toString().trim();
  return output === '' ? [] : output.split('\n').filter((line: string): boolean => line.length > ZERO);
};

const linesWhere = (
  predicate: (output: readonly string[]) => boolean,
): Check => (result: DeepReadonly<RunSpecResult<never>>): void => {
  expect(predicate(lines(result))).toBe(true);
};

export const countIs = (expected: number): Check => linesWhere(
  (output: readonly string[]): boolean => output.length === expected,
);

export const hasSuffix = (suffix: string): Check => {
  const matches = (line: string): boolean => line.endsWith(suffix);
  return linesWhere((output: readonly string[]): boolean => output.filter(matches).length > ZERO);
};

export const atLeastOne = (): Check => linesWhere((output: readonly string[]): boolean => output.length > ZERO);

export const countChecks = function countChecks(...values: readonly number[]): readonly Check[] {
  return values.map((value: number): Check => countIs(value));
};

export const repeatedChecks = function repeatedChecks(times: number, make: () => Check): readonly Check[] {
  return Array.from({ length: times }, (): Check => make());
};

type FindResult = DeepReadonly<RunSpecResult<unknown>>;
export const expectCount = (result: FindResult, expected: number): void => {
  expect(lines(result)).toHaveLength(expected);
};
export const foundAtLeastZero = (result: FindResult): void => {
  expect(result.result.metadata.found).not.toBeLessThan(ZERO);
};
