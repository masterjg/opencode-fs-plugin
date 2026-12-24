import { sandboxSetup, writeHook } from './batch1-suite.js';
import type { BeforeHook } from '../json-cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { pretty } from '../../src/tools/uptime.js';

/** Pads a byte count to the next four-byte boundary. */
const pad4 = (value: number): Buffer<ArrayBuffer> => {
  const remainder: number = value % mv('magic4');
  return Buffer.alloc((mv('magic4') - remainder) % mv('magic4'));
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

const fieldOf = (value: number): string => value.toString(mv('magic8')).padStart(mv('magic8'), '0');

/** Builds the numeric newc header fields for one member. */
const newcFields = function newcFields(name: string, size: number, mode: number): string {
  return [
    `${fieldOf(mv('magic1'))}${fieldOf(mode)}`,
    `${fieldOf(mv('magic0'))}${fieldOf(mv('magic0'))}${fieldOf(mv('magic1'))}`,
    `${fieldOf(mv('magic0'))}${fieldOf(size)}`,
    `${fieldOf(mv('magic0'))}${fieldOf(mv('magic0'))}`,
    `${fieldOf(mv('magic0'))}${fieldOf(mv('magic0'))}${fieldOf(Buffer.byteLength(name) + mv('magic1'))}`,
    fieldOf(mv('magic0')),
  ].join('');
};

/** Builds one newc-format cpio member entry. */
export const cpioEntry = function cpioEntry(
  name: string,
  size: number = mv('magic0'),
  mode: number = mv('magic0o100644'),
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
    `${name}/`.padEnd(mv('magic16'), ' '),
    (fields.mtime ?? '0').padStart(mv('magic12'), ' ').slice(-mv('magic12')),
    (fields.uid ?? '0').padStart(mv('magic6'), ' ').slice(-mv('magic6')),
    (fields.gid ?? '0').padStart(mv('magic6'), ' ').slice(-mv('magic6')),
    (fields.mode ?? '100644').padStart(mv('magic8'), ' ').slice(-mv('magic8')),
    String(size).padStart(mv('magic10'), ' ')
      .slice(-mv('magic10')),
    '`\n',
  ].join('');
};

/** Asserts every duration branch of `pretty`. */
export const expectUptime = function expectUptime(): void {
  expect(pretty(mv('magic0'))).toBe('up 0 minutes');
  expect(pretty(mv('magic90000'))).toBe('up 1 day, 1 hour, 0 minutes');
  expect(pretty(mv('magic172800') + mv('magic7200') + mv('magic120'))).toBe('up 2 days, 2 hours, 2 minutes');
  expect(pretty(mv('magic86460'))).toBe('up 1 day, 1 minute');
};

/** Creates the sandbox context for one case. */
export const setup = sandboxSetup('fs-batch1-branches-');

/** A fixed local clock whose UTC offset is forced to minus two hours. */
export const FAKE_DATE: Date = Object.assign(new Date('2020-01-02T03:04:05'), {
  getTimezoneOffset: (): number => mv('magic120'),
});
