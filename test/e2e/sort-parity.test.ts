import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  expectGeneralReadings,
  NUMERIC_KEYS,
  type NumericKeys,
  run,
  SELECTORS,
  stdoutOf,
  versioned,
} from './sort-parity-support.js';
import {
  namedKey147,
  namedKey148,
  namedKey158,
  namedKey159,
  namedKey160,
  namedKey166,
  namedKey82,
} from '../named-keys.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';

type TextPair = readonly [string, string];

const PARITY: Readonly<Record<string, () => Promise<void>>> = {
  // Cases run in definition order.
  [namedKey82]: async (): Promise<void> => {
    const ordered = await run({ check: true }, 'a\nb\n');
    expect(ordered.result).toMatchObject({ exitCode: mv('magic0'), metadata: { checked: true } });

    const disorder = await run({ check: true }, 'b\na\n');
    expect(disorder.result.exitCode).toBe(mv('magic1'));
    expect(stdoutOf(disorder)).toContain('disorder at line 2');

    const quiet = await run({ checkQuiet: true }, 'b\na\n');
    expect(quiet.result).toMatchObject({ exitCode: mv('magic1') });
    expect(quiet.result.stdout.length).toBe(mv('magic0'));
  },
  [namedKey147]: expectGeneralReadings,
  [namedKey148]: async (): Promise<void> => {
    const ordered: readonly [string, string] = ['v1.10\nv1.2\nv1.2.1\n', 'v1.2\nv1.2.1\nv1.10\n'];
    expect(await versioned(ordered[mv('magic0')])).toBe(ordered[mv('magic1')]);

    const pairs: readonly TextPair[] = [['b1\na1\n', 'a1\nb1\n'], ['v1.2\nv1.2\n', 'v1.2\nv1.2\n']];
    await Promise.all(pairs.map(async ([feed, wanted]: TextPair): Promise<void> => {
      expect(await versioned(feed)).toBe(wanted);
    }));

    const stablePrefix: readonly string[] = ['\n\n1\n', 'a\na1\n'];
    const stableInputs: readonly string[] = [...stablePrefix, 'a1\na\n'];
    const expectedStable: readonly string[] = [...stablePrefix, 'a\na1\n'];
    expect(await Promise.all(stableInputs.map(versioned))).toEqual(expectedStable);
  },
  [namedKey158]: async (): Promise<void> => {
    const numericOutputs = await Promise.all(
      NUMERIC_KEYS.map(async (item: NumericKeys): Promise<string> => {
        const [keys, [feed]] = item;
        return stdoutOf(await run({ keys }, feed));
      }),
    );
    expect(numericOutputs).toEqual(NUMERIC_KEYS.map(([, [, wanted]]): string => wanted));

    await eachSequential(SELECTORS, async ({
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
    const filters: readonly (readonly [Record<string, unknown>, string])[] = [
      [{ dictionary: true }, 'a-b\nab\n'],
      [{ ignoreNonPrinting: true }, 'a\x01b\nab\n'],
    ];
    await eachSequential(filters, async ([flags, feed]): Promise<void> => {
      expect(stdoutOf(await run(flags, feed))).toBe(feed);
    });
  },
  [namedKey166]: async (): Promise<void> => {
    const keyed = { field: mv('magic1'), separator: ':' };
    const rows = [
      { ...{ feed: 'a:2\na:1\n', flags: keyed }, ...{ wanted: 'a:1\na:2\n' } },
      { ...{ feed: 'a:2\na:1\n', flags: { ...keyed, stable: true } }, ...{ wanted: 'a:2\na:1\n' } },
      { ...{ feed: 'a b\nc d\n', flags: { field: mv('magic3') } }, ...{ wanted: 'a b\nc d\n' } },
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
