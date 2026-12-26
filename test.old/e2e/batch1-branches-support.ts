import {
  EIGHT,
  FOUR,
  ONE,
  SIX,
  SIXTEEN,
  TEN,
  TWELVE,
  ZERO,
} from '../../src/core/numbers.js';
import {
  NUMBER_120,
  NUMBER_172800,
  NUMBER_7200,
  NUMBER_86460,
  NUMBER_90000,
} from '../numbers.js';
import { sandboxSetup, writeHook } from './batch1-suite.js';
import type { BeforeHook } from '../case-builder.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { OCTAL_100644 } from '../../src/core/numbers-base.js';
import { pretty } from '../../src/tools/uptime.js';

/** Pads a byte count to the next four-byte boundary. */
const pad4 = (value: number): Buffer<ArrayBuffer> => {
  const remainder: number = value % FOUR;
  return Buffer.alloc((FOUR - remainder) % FOUR);
};

/** Builds a `before` hook that writes fixture files. */
export const seed = writeHook;

/** Builds a `before` hook that writes one concatenated binary fixture. */
export const seedArchive = (name: string, parts: DeepReadonly<readonly (string | Buffer)[]>): BeforeHook => {
  const buffers: readonly Buffer[] = parts.map(
    (part: DeepReadonly<string | Buffer>): Buffer => Buffer.from(part),
  );
  return seed({ [name]: Buffer.concat(buffers) });
};

const fieldOf = (value: number): string => value.toString(EIGHT).padStart(EIGHT, '0');

/** Builds the numeric newc header fields for one member. */
const newcFields = function newcFields(name: string, size: number, mode: number): string {
  return [
    `${fieldOf(ONE)}${fieldOf(mode)}`,
    `${fieldOf(ZERO)}${fieldOf(ZERO)}${fieldOf(ONE)}`,
    `${fieldOf(ZERO)}${fieldOf(size)}`,
    `${fieldOf(ZERO)}${fieldOf(ZERO)}`,
    `${fieldOf(ZERO)}${fieldOf(ZERO)}${fieldOf(Buffer.byteLength(name) + ONE)}`,
    fieldOf(ZERO),
  ].join('');
};

/** Builds one newc-format cpio member entry. */
export const cpioEntry = function cpioEntry(
  name: string,
  size: number = ZERO,
  mode: number = OCTAL_100644,
): Buffer {
  const header: Buffer<ArrayBuffer> = Buffer.from(`070701${newcFields(
    name,
    size,
    mode,
  )}`, 'ascii');
  const nameBuffer: Buffer<ArrayBuffer> = Buffer.from(`${name}\0`, 'utf8');
  const namePad: Buffer<ArrayBuffer> = pad4(nameBuffer.length);
  return Buffer.concat([
    header,
    nameBuffer,
    namePad,
    Buffer.alloc(size),
    pad4(size),
  ]);
};

type ArFields = Readonly<Partial<Record<'gid' | 'mode' | 'mtime' | 'uid', string>>>;

/** Builds one fixed-width `ar` member header. */
export const arHeader = function arHeader(
  name: string,
  size: number,
  fields: DeepReadonly<ArFields> = {},
): string {
  return [
    `${name}/`.padEnd(SIXTEEN, ' '),
    (fields.mtime ?? '0').padStart(TWELVE, ' ').slice(-TWELVE),
    (fields.uid ?? '0').padStart(SIX, ' ').slice(-SIX),
    (fields.gid ?? '0').padStart(SIX, ' ').slice(-SIX),
    (fields.mode ?? '100644').padStart(EIGHT, ' ').slice(-EIGHT),
    String(size).padStart(TEN, ' ')
      .slice(-TEN),
    '`\n',
  ].join('');
};

/** Asserts every duration branch of `pretty`. */
export const expectUptime = function expectUptime(): void {
  expect(pretty(ZERO)).toBe('up 0 minutes');
  expect(pretty(NUMBER_90000)).toBe('up 1 day, 1 hour, 0 minutes');
  expect(pretty(NUMBER_172800 + NUMBER_7200 + NUMBER_120)).toBe('up 2 days, 2 hours, 2 minutes');
  expect(pretty(NUMBER_86460)).toBe('up 1 day, 1 minute');
};

/** Creates the sandbox context for one case. */
export const setup = sandboxSetup('fs-batch1-branches-');

/** A fixed local clock whose UTC offset is forced to minus two hours. */
export const FAKE_DATE: Date = Object.assign(new Date('2020-01-02T03:04:05'), {
  getTimezoneOffset: (): number => NUMBER_120,
});
