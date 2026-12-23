import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic1000,
  magic12345,
  magic256,
  magic4,
  magic4096,
  magic42,
  magic7,
  magic999999,
} from '../magic-numbers.js';
import {
  parseStat,
  type ProcessInfo,
  readProcess,
} from '../../src/core/procfs.js';
import { NO_VALUE } from '../../src/core/absent.js';

const tail: string = 'S 1 1 1 0 -1 4194560 0 0 0 0 0 0 0 0 20 0 4 0 12345 100000 256';

/**
 * Builds a stat row around a command name.
 *
 * @param pid - Process id prefix.
 * @param comm - Command name.
 * @returns The stat row text.
 */
const row = function row(pid: number, comm: string): string {
  return `${pid} (${comm}) ${tail}`;
};

const commCase = async function commCase(): Promise<void> {
  expect(parseStat(
    magic7,
    row(magic7, 'solo'),
    NO_VALUE,
    magic0,
  )?.command).toBe('solo');
  expect(parseStat(
    magic7,
    row(magic7, 'empty'),
    Buffer.alloc(magic0),
    magic0,
  )?.command).toBe('empty');
  const malformed: readonly [string, Buffer | undefined][] = [
    ['no parentheses here', NO_VALUE],
    ['7 (short) S 1', NO_VALUE],
  ];
  for (const [text, buffer] of malformed) {
    expect(parseStat(
      magic7,
      text,
      buffer,
      magic0,
    )).toBeUndefined();
  }
  await expect(readProcess(magic999999)).resolves.toBeUndefined();
};

const commandLineCase = function commandLineCase(): void {
  const parsed: ProcessInfo | undefined = parseStat(
    magic42,
    row(magic42, 'a b'),
    Buffer.from('node\0test\0'),
    magic1000,
  );
  expect(parsed).toMatchObject({
    comm: 'a b',
    command: 'node test',
    pid: magic42,
    ppid: magic1,
    rssBytes: magic256 * magic4096,
    startTime: magic12345,
    state: 'S',
    threads: magic4,
    uid: magic1000,
  });
};

describe('procfs stat parsing', (): void => {
  const cases: readonly (readonly [string, () => void | Promise<void>])[] = [
    ['falls back to comm and rejects malformed rows', commCase],
    ['parses comm with spaces and command lines', commandLineCase],
  ];
  for (const [name, run] of cases) {
    it(name, run);
  }
});
