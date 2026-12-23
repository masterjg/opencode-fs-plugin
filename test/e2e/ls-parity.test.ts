import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { makeSandbox, runSpec } from '../helpers.js';
import {
  namedKey167,
  namedKey168,
  namedKey172,
  namedKey69,
  namedKey74,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { lsTool } from '../../src/tools/ls.js';
import { magic0 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** A single ls invocation with the expectations applied to its output. */
interface LsRow {
  check?: (stdout: string, outputs: Readonly<Record<string, string>>) => void;
  contains?: string;
  excludes?: string;
  flags: Readonly<Record<string, unknown>>;

  /** Identifies the row when a later checker compares against its output. */
  id: string;
  match?: RegExp;
}

/** A named parity test and the rows it runs in order. */
interface LsSuite {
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
const lineIndex = (stdout: string, name: string): number => stdout.trim().split('\n')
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

/**
 * Asserts natural version ordering of the fixture names.
 *
 * @param stdout -
 * @returns
 */
const versionOrder = (stdout: string): void => {
  expect(lineIndex(stdout, 'v1.2')).toBeLessThan(lineIndex(stdout, 'v1.10'));
  expect(lineIndex(stdout, 'a1')).toBeLessThan(lineIndex(stdout, 'b1'));
};

const OMITTED_FIELDS: readonly ('noOwner' | 'noGroup')[] = ['noOwner', 'noGroup'];

const omissionRows: readonly LsRow[] = OMITTED_FIELDS.map((flag: 'noOwner' | 'noGroup'): LsRow => ({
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
const suite = (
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
 * @param suites -
 * @returns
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

const describeSuites = (suites: DeepReadonly<readonly LsSuite[]>): void => {
  describe('ls parity flags', (): void => {
    suites.forEach((entry: DeepReadonly<LsSuite>): void => {
      it(entry.name, async (): Promise<void> => await runLsSuite(entry));
    });
  });
};

const SUITES: readonly LsSuite[] = [
  suite('supports block sizes, numeric ids, owner/group omission and quoting', [
    {
      flags: { size: true },
      id: 'sized',
      match: /^\d+ /mu,
    },
    {
      flags: { numericIds: true },
      id: 'numeric',
      match: /^[-dl].*\s\d+\s\d+\s/u,
    },
    { flags: { long: true }, id: 'long' },
    ...omissionRows,
    {
      flags: {
        human: true,
        long: true,
        size: true,
      },
      id: 'longSized',
      match: /\d+(?:\.\d+)?[KMG]? /u,
    },
    {
      contains: '"a.log"',
      flags: { quote: true },
      id: 'quoted',
    },
  ]),
  suite(
    'supports slash, version, extension and directory-first sorting',
    [
      {
        contains: 'dir/',
        flags: { slash: true },
        id: 'slash',
      },
      {
        check: versionOrder,
        flags: { versionSort: true },
        id: 'version',
      },
      {
        check: (stdout: string): void => {
          expect(lineIndex(stdout, 'z.md')).toBeLessThan(lineIndex(stdout, 'b.txt'));
        },
        flags: { extensionSort: true },
        id: 'extension',
      },
      {
        check: (stdout: string): void => {
          expect(stdout.split('\n')[magic0]).toBe('dir');
        },
        flags: { groupDirectoriesFirst: true },
        id: 'grouped',
      },
    ],
    { [namedKey172]: 'z' },
  ),
  suite('supports timestamp styles and hide/ignore filters', [
    {
      flags: { long: true, timeStyle: 'long-iso' },
      id: 'longIso',
      match: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/u,
    },
    {
      flags: { fullTime: true, long: true },
      id: 'full',
      match: /\+0000 /u,
    },
    {
      flags: { long: true, timeStyle: 'full-iso' },
      id: 'fullIso',
      match: /\+0000 /u,
    },
    {
      flags: { long: true, timeStyle: 'iso' },
      id: 'iso',
      match: /\d{2}-\d{2} \d{2}:\d{2}/u,
    },
    {
      flags: { long: true, timeStyle: 'locale' },
      id: 'locale',
      match: /[A-Z][a-z]{2} /u,
    },
    {
      excludes: 'a.log',
      flags: { hide: ['*.log'] },
      id: 'hidden',
    },
    {
      contains: 'a.log',
      flags: { hide: [], ignore: [] },
      id: 'emptyPatterns',
    },
    {
      excludes: 'b.txt',
      flags: { ignore: ['*.txt'] },
      id: 'ignored',
    },
  ]),
];

describeSuites(SUITES);
