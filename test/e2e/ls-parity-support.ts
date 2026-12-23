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

/** A single ls invocation with the expectations applied to its output. */
export interface LsRow {
  check?: (stdout: string, outputs: Readonly<Record<string, string>>) => void;
  contains?: string;
  excludes?: string;
  flags: Readonly<Record<string, unknown>>;

  /** Identifies the row when a later checker compares against its output. */
  id: string;
  match?: RegExp;
}

/** A named parity test and the rows it runs in order. */
export interface LsSuite {
  files?: Readonly<Record<string, string>>;
  name: string;
  rows: readonly LsRow[];
}

/**
 * Counts the whitespace-separated fields of the first non-total line.
 *
 * @param value -
 * @returns
 */
const fieldCount = (value: string): number => {
  const line: string | undefined = value.split('\n').find((entry: string): boolean => !entry.startsWith('total '));
  if (line === NO_VALUE) {
    throw new Error('expected a non-total line');
  }
  return line.trim().split(/\s+/u).length;
};

/**
 * Returns the position of a name among the listing lines.
 *
 * @param stdout -
 * @param name -
 * @returns
 */
export const lineIndex = (stdout: string, name: string): number => stdout.trim().split('\n')
  .indexOf(name);

/**
 * Asserts that an output omits one owner/group field of the long listing.
 *
 * @param stdout -
 * @param outputs -
 * @returns
 */
const fewerFieldsThanLong = (stdout: string, outputs: Readonly<Record<string, string>>): void => {
  expect(fieldCount(stdout)).toBeLessThan(fieldCount(outputs.long ?? ''));
};

const OMITTED_FIELDS: readonly ('noOwner' | 'noGroup')[] = ['noOwner', 'noGroup'];

export const omissionRows: readonly LsRow[] = OMITTED_FIELDS.map((flag: 'noOwner' | 'noGroup'): LsRow => ({
  check: fewerFieldsThanLong,
  flags: { [flag]: true, long: true },
  id: flag,
}));

/**
 * Creates a sandbox seeded with the ls parity fixture entries.
 *
 * @param files - Extra entries keyed by fixture name.
 * @returns The sandbox.
 */
const setup = async (files: Readonly<Record<string, string>> = {}): Promise<Sandbox> => {
  const { root, sb } = await makeSandbox('fs-ls-parity-');
  const entries: Record<string, string> = {
    a1: 'x',
    b1: 'x',
    [namedKey69]: 'a',
    [namedKey74]: 'b',
    [namedKey167]: 'x',
    [namedKey168]: 'x',
    ...files,
  };
  await fs.mkdir(path.join(root, 'dir'));
  await Promise.all(
    Object.entries(entries).map(async ([name, body]: DeepReadonly<[string, string]>): Promise<void> => {
      await fs.writeFile(path.join(root, name), body);
    }),
  );
  await fs.symlink('a.log', path.join(root, 'link'));
  return sb;
};

/**
 * Registers one named parity test.
 *
 * @param name - Test name.
 * @param rows - Invocations to run in order.
 * @param files - Extra fixture entries keyed by name.
 * @returns The suite.
 */
export const suite = (
  name: string,
  rows: DeepReadonly<readonly LsRow[]>,
  files?: Readonly<Record<string, string>>,
): LsSuite => {
  if (files === NO_VALUE) {
    return { name, rows };
  }
  return {
    files,
    name,
    rows,
  };
};

/**
 * Registers every parity suite as a test.
 *
 * @param entry - Suite to run.
 * @returns Resolves after every row has run.
 */
const runLsSuite = async (entry: DeepReadonly<LsSuite>): Promise<void> => {
  const sb: Sandbox = await setup(entry.files);
  const outputs: Record<string, string> = {};
  await eachSequential(entry.rows, async (row): Promise<void> => {
    const { result } = await runSpec(
      lsTool,
      row.flags,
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

/**
 * Registers the supplied parity suites as tests.
 *
 * @param suites - Parity suites to register.
 */
export const describeSuites = (suites: DeepReadonly<readonly LsSuite[]>): void => {
  describe('ls parity flags', (): void => {
    suites.forEach((entry: DeepReadonly<LsSuite>): void => {
      it(entry.name, async (): Promise<void> => await runLsSuite(entry));
    });
  });
};
