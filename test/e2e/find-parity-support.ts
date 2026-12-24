import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CaseContext, CaseExpectation } from '../cases.js';
import {
  namedKey16,
  namedKey17,
  namedKey19,
  namedKey20,
  namedKey21,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { fixtureFromJson } from './misc-json-fixture.js';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';
import type { StatsFs } from 'node:fs';

export type Check = NonNullable<CaseExpectation['check']>;

export interface Owner {
  readonly gid: number;
  readonly name: string;
  readonly uid: number;
}

const OWNER: Owner = {
  ...{ gid: process.getgid?.() ?? mv('magic0'), name: os.userInfo().username },
  ...{ uid: process.getuid?.() ?? mv('magic0') },
};

export const OWNER_INFO: Owner = OWNER;

const FS_STATS: StatsFs = await fs.statfs(os.tmpdir());
const FS_TYPES: readonly string[] = `${namedKey16} ${namedKey17} ${namedKey19} ${namedKey20} ${namedKey21}`.split(' ');
const FS_LABELS: readonly string[] = 'xfs tmpfs overlay btrfs ext4'.split(' ');
const FS_NAMES: ReadonlyMap<string, string> = new Map(
  FS_TYPES.map((key: string, index: number): [string, string] => [key, FS_LABELS[index] ?? '']),
);

export const FS_TYPE: string = FS_NAMES.get(String(FS_STATS.type)) ?? `0x${FS_STATS.type.toString(mv('magic16'))}`;

export const PRINTF_FORMAT: string = '%p|%f|%h|%P|%s|%m|%M|%u|%U|%g|%G|%y|%Y|%i|%n|%d|%l|%b'
  + '|%k|%D|%F|%a|%A|%c|%C|%t|%T|%%|%Q|%T@|%A@|%C@|\\t|\\0|\\\\|\\q|%';

export const seedFile = async (
  context: DeepReadonly<CaseContext>,
  entry: readonly [string, string],
): Promise<void> => {
  const [name, content] = entry;
  await fs.writeFile(path.join(context.root, name), content);
};

const FIXTURE_JSON: string = '{"a.txt":"alpha","b.log":"beta","sub/c.txt":"gamma",'
  + '"hard":{"hardlink":"a.txt"},"link":{"symlink":"a.txt"}}';
export const setup = async (): Promise<CaseContext> => await fixtureFromJson('fs-find-parity-', FIXTURE_JSON);

export const lines = (result: DeepReadonly<RunSpecResult<unknown>>): string[] => {
  const output: string = result.result.stdout.toString().trim();
  return output === '' ? [] : output.split('\n').filter((line: string): boolean => line.length > mv('magic0'));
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
  return linesWhere((output: readonly string[]): boolean => output.filter(matches).length > mv('magic0'));
};

export const atLeastOne = (): Check => linesWhere((output: readonly string[]): boolean => output.length > mv('magic0'));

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
  expect(result.result.metadata.found).not.toBeLessThan(mv('magic0'));
};
