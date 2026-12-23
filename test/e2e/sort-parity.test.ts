import {
  bufferStream,
  makeRoot,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic3,
} from '../magic-numbers.js';
import {
  namedKey147,
  namedKey148,
  namedKey158,
  namedKey159,
  namedKey160,
  namedKey166,
  namedKey82,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';
import { sortTool } from '../../src/tools/sort.js';

type Args = Record<string, unknown>;

/**
 * Runs the sort tool against a fresh sandbox with text stdin.
 *
 * @param input -
 * @param text -
 * @returns
 */
const run = async function run(input: DeepReadonly<Args>, text: string): Promise<RunSpecResult<unknown>> {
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
const stdoutOf = function stdoutOf<T>(result: DeepReadonly<RunSpecResult<T>>): string {
  return Buffer.from(result.result.stdout).toString('utf8');
};

/**
 * Runs one version-sorted input.
 *
 * @param feed -
 * @returns
 */
const versioned = async function versioned(feed: string): Promise<string> {
  return stdoutOf(await run({ version: true }, feed));
};

const PARITY: Readonly<Record<string, () => Promise<void>>> = {
  // Cases run in definition order.
  [namedKey82]: async (): Promise<void> => {
    const ordered = await run({ check: true }, 'a\nb\n');
    expect(ordered.result).toMatchObject({ exitCode: magic0, metadata: { checked: true } });

    const disorder = await run({ check: true }, 'b\na\n');
    expect(disorder.result.exitCode).toBe(magic1);
    expect(stdoutOf(disorder)).toContain('disorder at line 2');

    const quiet = await run({ checkQuiet: true }, 'b\na\n');
    expect(quiet.result).toMatchObject({ exitCode: magic1 });
    expect(quiet.result.stdout.length).toBe(magic0);
  },
  [namedKey147]: async (): Promise<void> => {
    const readings = [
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
    const outputs: readonly string[] = await Promise.all(
      readings.map(
        async ({
          flags,
          feed,
        }: DeepReadonly<
          | {
            feed: string;
            flags: { generalNumeric: boolean; humanNumeric?: never };
            want: string;
          }
          | {
            feed: string;
            flags: { generalNumeric?: never; humanNumeric: boolean };
            want: string;
          }
        >): Promise<string> => stdoutOf(await run(flags, feed)),
      ),
    );
    expect(outputs).toEqual(
      readings.map(
        ({
          want,
        }: DeepReadonly<
          | {
            feed: string;
            flags: { generalNumeric: boolean; humanNumeric?: never };
            want: string;
          }
          | {
            feed: string;
            flags: { generalNumeric?: never; humanNumeric: boolean };
            want: string;
          }
        >): string => want,
      ),
    );
  },
  [namedKey148]: async (): Promise<void> => {
    const ordered: readonly [string, string] = ['v1.10\nv1.2\nv1.2.1\n', 'v1.2\nv1.2.1\nv1.10\n'];
    expect(await versioned(ordered[magic0])).toBe(ordered[magic1]);

    const pairs: readonly (readonly [string, string])[] = [
      ['b1\na1\n', 'a1\nb1\n'],
      ['v1.2\nv1.2\n', 'v1.2\nv1.2\n'],
    ];
    await eachSequential(pairs, async ([feed, wanted]): Promise<void> => {
      expect(await versioned(feed)).toBe(wanted);
    });

    const stable: readonly string[] = [
      '\n\n1\n',
      'a\na1\n',
      'a1\na\n',
    ];
    expect(await Promise.all(stable.map(versioned))).toEqual([
      '\n\n1\n',
      'a\na1\n',
      'a\na1\n',
    ]);
  },
  [namedKey158]: async (): Promise<void> => {
    const numeric: readonly (readonly [
      readonly string[],
      string,
      string,
    ])[] = [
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
    const numericOutputs = await Promise.all(
      numeric.map(async ([keys, feed]): Promise<string> => stdoutOf(await run({ keys }, feed))),
    );
    expect(numericOutputs).toEqual(numeric.map(([
      , ,
      wanted,
    ]): string => wanted));

    const selectors = [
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
    await eachSequential(selectors, async ({
      keys,
      feed,
      wanted,
    }): Promise<void> => {
      expect(stdoutOf(await run({ keys }, feed))).toBe(wanted);
    });

    const separated = await run({ keys: ['2,2n'], separator: ':' }, 'x:10\ny:2\n');
    expect(stdoutOf(separated)).toBe('y:2\nx:10\n');

    const tie = await run({ ignoreCase: true, reverse: true }, 'A\na\n');
    expect(stdoutOf(tie).trim()
      .split('\n')
      .sort()).toEqual(['A', 'a']);

    await expect(run({ keys: ['bad'] }, 'a\n')).rejects.toMatchObject({ code: 'invalid' });
  },
  [namedKey159]: async (): Promise<void> => {
    const sealed = await run({ zeroTerminated: true }, 'b\0a');
    expect(stdoutOf(sealed)).toBe('a\0b\0');
  },
  [namedKey160]: async (): Promise<void> => {
    const filters: readonly (readonly [Args, string])[] = [
      [{ dictionary: true }, 'a-b\nab\n'],
      [{ ignoreNonPrinting: true }, 'a\x01b\nab\n'],
    ];
    await eachSequential(filters, async ([flags, feed]): Promise<void> => {
      expect(stdoutOf(await run(flags, feed))).toBe(feed);
    });
  },
  [namedKey166]: async (): Promise<void> => {
    const keyed = { field: magic1, separator: ':' };
    const rows = [
      {
        feed: 'a:2\na:1\n',
        flags: keyed,
        wanted: 'a:1\na:2\n',
      },
      {
        feed: 'a:2\na:1\n',
        flags: { ...keyed, stable: true },
        wanted: 'a:2\na:1\n',
      },
      {
        feed: 'a b\nc d\n',
        flags: { field: magic3 },
        wanted: 'a b\nc d\n',
      },
    ];
    await eachSequential(rows, async (row): Promise<void> => {
      expect(stdoutOf(await run(row.flags, row.feed))).toBe(row.wanted);
    });
  },
};

describe('sort parity flags', (): void => {
  Object.entries(PARITY).forEach(([name, body]: readonly [string, () => Promise<void>]): void => {
    it(name, body);
  });
});
