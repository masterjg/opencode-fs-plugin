import {
  bufferStream,
  makeRoot,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';
import { sortTool } from '../../src/tools/sort.js';

type Args = Record<string, unknown>;
type GeneralFlags =
  | { generalNumeric: boolean; humanNumeric?: never }
  | { generalNumeric?: never; humanNumeric: boolean };

/** One general or human numeric sort reading. */
export interface GeneralReading {
  readonly feed: string;
  readonly flags: GeneralFlags;
  readonly want: string;
}

/** One GNU key specification, input, and expected output. */
export type NumericKeys = readonly [
  readonly string[],
  string,
  string,
];

/** One key-selector sort case. */
export interface Selector {
  readonly feed: string;
  readonly keys: readonly string[];
  readonly wanted: string;
}

export const GENERAL_READINGS: readonly GeneralReading[] = [
  {
    feed: '1e2\n20\n3\n',
    flags: { generalNumeric: true },
    want: '3\n20\n1e2\n',
  },
  {
    feed: '1M\n500\n2K\n',
    flags: { humanNumeric: true },
    want: '500\n2K\n1M\n',
  },
  {
    feed: 'abc\n1K\n',
    flags: { humanNumeric: true },
    want: 'abc\n1K\n',
  },
];

export const NUMERIC_KEYS: readonly NumericKeys[] = [
  [
    ['2,2n'],
    'x 10\ny 2\n',
    'y 2\nx 10\n',
  ],
  [
    ['2,2nr'],
    'x 10\ny 2\n',
    'x 10\ny 2\n',
  ],
  [
    ['2.1,2.2'],
    'x ac\ny ab\n',
    'y ab\nx ac\n',
  ],
];

export const SELECTORS: readonly Selector[] = [
  {
    feed: 'b 1\na 2\na 1\n',
    keys: ['1,1', '2,2n'],
    wanted: 'a 1\na 2\nb 1\n',
  },
  {
    feed: 'x 2\ny 10\n',
    keys: ['2'],
    wanted: 'y 10\nx 2\n',
  },
  {
    feed: 'x  b\ny a\n',
    keys: ['2b'],
    wanted: 'y a\nx  b\n',
  },
  {
    feed: 'a 2\na 1\n',
    keys: ['1,1'],
    wanted: 'a 1\na 2\n',
  },
];

/**
 * Runs the sort tool against a fresh sandbox with text stdin.
 *
 * @param input -
 * @param text -
 * @returns
 */
export const run = async function run(input: DeepReadonly<Args>, text: string): Promise<RunSpecResult<unknown>> {
  const root: string = await makeRoot('fs-sort-parity-');
  runtimeRoots().push(root);
  return await runSpec(
    sortTool,
    input,
    await Sandbox.create(root),
    { stdin: bufferStream(text) },
  );
};

/**
 * Decodes the stdout of a completed sort run.
 *
 * @param result -
 * @returns
 */
export const stdoutOf = function stdoutOf<T>(result: DeepReadonly<RunSpecResult<T>>): string {
  return Buffer.from(result.result.stdout).toString('utf8');
};

/**
 * Runs one version-sorted input.
 *
 * @param feed -
 * @returns
 */
export const versioned = async function versioned(feed: string): Promise<string> {
  return stdoutOf(await run({ version: true }, feed));
};

/**
 * Checks the numeric sorting reading table.
 *
 * @returns Resolves after all checks.
 */
export const expectGeneralReadings = async function expectGeneralReadings(): Promise<void> {
  const outputs: readonly string[] = await Promise.all(
    GENERAL_READINGS.map(
      async (reading: DeepReadonly<GeneralReading>): Promise<string> => {
        const output = await run(reading.flags, reading.feed);
        return stdoutOf(output);
      },
    ),
  );
  expect(outputs).toEqual(GENERAL_READINGS.map((reading: DeepReadonly<GeneralReading>): string => reading.want));
};
