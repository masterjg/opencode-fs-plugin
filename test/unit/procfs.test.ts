import {
  parseStat,
  type ProcessInfo,
  readProcess,
} from '../../src/core/procfs.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

const tail: string = 'S 1 1 1 0 -1 4194560 0 0 0 0 0 0 0 0 20 0 4 0 12345 100000 256';

/** Builds a stat row around a command name. */
const row = function row(pid: number, comm: string): string {
  return `${pid} (${comm}) ${tail}`;
};

const commCase = async function commCase(): Promise<void> {
  expect(parseStat(
    mv('magic7'),
    row(mv('magic7'), 'solo'),
    NO_VALUE,
    mv('magic0'),
  )?.command).toBe('solo');
  expect(parseStat(
    mv('magic7'),
    row(mv('magic7'), 'empty'),
    Buffer.alloc(mv('magic0')),
    mv('magic0'),
  )?.command).toBe('empty');
  const malformed: readonly [string, Buffer | undefined][] = [
    ['no parentheses here', NO_VALUE],
    ['7 (short) S 1', NO_VALUE],
  ];
  for (const [text, buffer] of malformed) {
    expect(parseStat(
      mv('magic7'),
      text,
      buffer,
      mv('magic0'),
    )).toBeUndefined();
  }
  await expect(readProcess(mv('magic999999'))).resolves.toBeUndefined();
};

const commandLineCase = function commandLineCase(): void {
  const parsed: ProcessInfo | undefined = parseStat(
    mv('magic42'),
    row(mv('magic42'), 'a b'),
    Buffer.from('node\0test\0'),
    mv('magic1000'),
  );
  expect(parsed).toMatchObject({
    ...{ comm: 'a b', command: 'node test' },
    ...{ pid: mv('magic42'), ppid: mv('magic1') },
    ...{ rssBytes: mv('magic256') * mv('magic4096'), startTime: mv('magic12345') },
    ...{ state: 'S', threads: mv('magic4') },
    ...{ uid: mv('magic1000') },
  });
};

defineSuite('procfs stat parsing', [
  ['falls back to comm and rejects malformed rows', commCase],
  ['parses comm with spaces and command lines', commandLineCase],
]);
