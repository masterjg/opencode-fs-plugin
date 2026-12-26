import {
  BYTE_COUNT,
  FOUR,
  ONE,
  PAGE_SIZE,
  SEVEN,
  THOUSAND,
  ZERO,
} from '../../src/core/numbers.js';
import {
  NUMBER_12345,
  NUMBER_42,
  NUMBER_999999,
} from '../numbers.js';
import {
  parseStat,
  type ProcessInfo,
  readProcess,
} from '../../src/core/procfs.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';

const tail: string = 'S 1 1 1 0 -1 4194560 0 0 0 0 0 0 0 0 20 0 4 0 12345 100000 256';

/** Builds a stat row around a command name. */
const row = function row(pid: number, comm: string): string {
  return `${pid} (${comm}) ${tail}`;
};

const commCase = async function commCase(): Promise<void> {
  expect(parseStat(
    SEVEN,
    row(SEVEN, 'solo'),
    NO_VALUE,
    ZERO,
  )?.command).toBe('solo');
  expect(parseStat(
    SEVEN,
    row(SEVEN, 'empty'),
    Buffer.alloc(ZERO),
    ZERO,
  )?.command).toBe('empty');
  const malformed: readonly [string, Buffer | undefined][] = [
    ['no parentheses here', NO_VALUE],
    ['7 (short) S 1', NO_VALUE],
  ];
  for (const [text, buffer] of malformed) {
    expect(parseStat(
      SEVEN,
      text,
      buffer,
      ZERO,
    )).toBeUndefined();
  }
  await expect(readProcess(NUMBER_999999)).resolves.toBeUndefined();
};

const commandLineCase = function commandLineCase(): void {
  const parsed: ProcessInfo | undefined = parseStat(
    NUMBER_42,
    row(NUMBER_42, 'a b'),
    Buffer.from('node\0test\0'),
    THOUSAND,
  );
  expect(parsed).toMatchObject({
    ...{ comm: 'a b', command: 'node test' },
    ...{ pid: NUMBER_42, ppid: ONE },
    ...{ rssBytes: BYTE_COUNT * PAGE_SIZE, startTime: NUMBER_12345 },
    ...{ state: 'S', threads: FOUR },
    ...{ uid: THOUSAND },
  });
};

defineSuite('procfs stat parsing', [
  ['falls back to comm and rejects malformed rows', commCase],
  ['parses comm with spaces and command lines', commandLineCase],
]);
