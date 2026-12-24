import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  makeSandbox,
  runSpec,
} from '../helpers.js';
import {
  namedKey167,
  namedKey168,
  namedKey69,
  namedKey74,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { lsTool } from '../../src/tools/ls.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

export interface LsRow {
  readonly args: Readonly<Record<string, unknown>>;
  readonly check?: (stdout: string, outputs: Readonly<Record<string, string>>) => void;
  readonly contains?: string;
  readonly excludes?: string;
  readonly id: string;
  readonly match?: RegExp;
}

export interface LsSuite {
  files?: Readonly<Record<string, string>>;
  name: string;
  rows: readonly LsRow[];
}

const fieldCount = (value: string): number => {
  const line = value.split('\n').find((entry: string): boolean => !entry.startsWith('total '));
  if (line === NO_VALUE) {
    throw new Error('expected a non-total line');
  }
  return line.trim().split(/\s+/u).length;
};

export const lineIndex = (stdout: string, name: string): number => stdout.trim().split('\n')
  .indexOf(name);

const fewerFieldsThanLong = (stdout: string, outputs: Readonly<Record<string, string>>): void => {
  expect(fieldCount(stdout)).toBeLessThan(fieldCount(outputs.long ?? ''));
};

const OMITTED_FIELDS: readonly ('noOwner' | 'noGroup')[] = ['noOwner', 'noGroup'];

export const omissionRows: readonly LsRow[] = OMITTED_FIELDS.map((flag: 'noOwner' | 'noGroup'): LsRow => ({
  ...{ args: { [flag]: true, long: true }, check: fewerFieldsThanLong },
  ...{ id: flag },
}));

const setup = async (files: Readonly<Record<string, string>> = {}): Promise<Sandbox> => {
  const { root, sb } = await makeSandbox('fs-ls-parity-');
  const entries: Record<string, string> = { a1: 'x', b1: 'x' };
  Object.assign(entries, { [namedKey69]: 'a', [namedKey74]: 'b' });
  Object.assign(entries, { [namedKey167]: 'x', [namedKey168]: 'x' });
  Object.assign(entries, files);
  await fs.mkdir(path.join(root, 'dir'));
  await Promise.all(Object.entries(entries).map(async ([name, body]: readonly [string, string]): Promise<void> => {
    await fs.writeFile(path.join(root, name), body);
  }));
  await fs.symlink('a.log', path.join(root, 'link'));
  return sb;
};

type SuiteRows = DeepReadonly<readonly LsRow[]>;
type FileTree = Readonly<Record<string, string>>;

export const suite = function suite(name: string, rows: SuiteRows, files?: FileTree): LsSuite {
  const base: LsSuite = { name, rows };
  return files === NO_VALUE ? base : { ...base, files };
};
const runLsSuite = async function runLsSuite(entry: DeepReadonly<LsSuite>): Promise<void> {
  const sb: Sandbox = await setup(entry.files);
  const outputs: Record<string, string> = {};
  await eachSequential(entry.rows, async (row): Promise<void> => {
    const { result } = await runSpec(
      lsTool,
      row.args,
      sb,
    );
    const stdout: string = result.stdout.toString();
    outputs[row.id] = stdout;
    if (row.match !== NO_VALUE) {
      expect(stdout).toMatch(row.match);
    }
    if (row.contains !== NO_VALUE) {
      expect(stdout).toContain(row.contains);
    }
    if (row.excludes !== NO_VALUE) {
      expect(stdout).not.toContain(row.excludes);
    }
    row.check?.(stdout, outputs);
  });
};

export const describeSuites = (suites: DeepReadonly<readonly LsSuite[]>): void => {
  describe('ls parity flags', (): void => {
    suites.forEach((entry: DeepReadonly<LsSuite>): void => {
      it(entry.name, async (): Promise<void> => await runLsSuite(entry));
    });
  });
};
