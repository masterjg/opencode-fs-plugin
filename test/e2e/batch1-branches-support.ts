import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic0o100644,
  magic1,
  magic10,
  magic12,
  magic120,
  magic16,
  magic172800,
  magic2,
  magic2020,
  magic3,
  magic4,
  magic5,
  magic6,
  magic7200,
  magic8,
  magic86460,
  magic90000,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeSandbox } from '../helpers.js';
import { pretty } from '../../src/tools/uptime.js';

/**
 * Pads a byte count to the next four-byte boundary.
 *
 * @param value - Byte count.
 * @returns The padding buffer.
 */
const pad4 = (value: number): Buffer<ArrayBuffer> => {
  const remainder: number = value % magic4;
  const difference: number = magic4 - remainder;
  return Buffer.alloc(difference % magic4);
};

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
export const seed = function seed(
  files: DeepReadonly<Readonly<Record<string, string | Buffer>>>,
): (context: DeepReadonly<CaseContext>) => Promise<void> {
  return async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await Promise.all(
      Object.entries(files).map(async ([name, content]: DeepReadonly<[string, string | Buffer]>): Promise<void> => {
        await fs.writeFile(path.join(root, name), content);
      }),
    );
  };
};

/**
 * Builds a `before` hook that writes one concatenated binary fixture.
 *
 * @param name - Relative fixture file name.
 * @param parts - Ordered archive fragments.
 * @returns The hook that writes the fixture.
 */
export const seedArchive = function seedArchive(
  name: string,
  parts: DeepReadonly<readonly (string | Buffer)[]>,
): (context: DeepReadonly<CaseContext>) => Promise<void> {
  return seed({ [name]: Buffer.concat(parts.map((part: DeepReadonly<string | Buffer>): Buffer => Buffer.from(part))) });
};

/**
 * Builds one newc-format cpio member entry.
 *
 * @param name - Member name.
 * @param size - Member size in bytes.
 * @param mode - Member mode bits.
 * @returns The encoded member.
 */
export const cpioEntry = function cpioEntry(name: string, size: number = magic0, mode: number = magic0o100644): Buffer {
  const fields: string = [
    magic1,
    mode,
    magic0,
    magic0,
    magic1,
    magic0,
    size,
    magic0,
    magic0,
    magic0,
    magic0,
    Buffer.byteLength(name) + magic1,
    magic0,
  ]
    .map((value: number): string => value.toString(magic8).padStart(magic8, '0'))
    .join('');
  const header: Buffer<ArrayBuffer> = Buffer.from(`070701${fields}`, 'ascii');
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

/**
 * Builds one fixed-width `ar` member header.
 *
 * @param name - Member name.
 * @param size - Member size in bytes.
 * @param fields - Raw header fields; empty strings exercise the defaults.
 * @returns The 60-byte header text.
 */
export const arHeader = function arHeader(
  name: string,
  size: number,
  fields: DeepReadonly<{
    gid?: string;
    mode?: string;
    mtime?: string;
    uid?: string;
  }> = {},
): string {
  return [
    `${name}/`.padEnd(magic16, ' '),
    (fields.mtime ?? '0').padStart(magic12, ' ').slice(-magic12),
    (fields.uid ?? '0').padStart(magic6, ' ').slice(-magic6),
    (fields.gid ?? '0').padStart(magic6, ' ').slice(-magic6),
    (fields.mode ?? '100644').padStart(magic8, ' ').slice(-magic8),
    String(size).padStart(magic10, ' ')
      .slice(-magic10),
    '`\n',
  ].join('');
};

/**
 * Asserts every duration branch of `pretty`.
 *
 * @returns Nothing.
 */
export const expectUptime = function expectUptime(): void {
  expect(pretty(magic0)).toBe('up 0 minutes');
  expect(pretty(magic90000)).toBe('up 1 day, 1 hour, 0 minutes');
  expect(pretty(magic172800 + magic7200 + magic120)).toBe('up 2 days, 2 hours, 2 minutes');
  expect(pretty(magic86460)).toBe('up 1 day, 1 minute');
};

/**
 * Creates the sandbox context for one case.
 *
 * @returns The fixture context.
 */
export const setup = async function setup(): Promise<CaseContext> {
  return await makeSandbox('fs-batch1-branches-');
};

/** A fixed local clock whose UTC offset is forced to minus two hours. */
export const FAKE_DATE: Date = Object.assign(new Date(
  magic2020,
  magic0,
  magic2,
  magic3,
  magic4,
  magic5,
), {
  getTimezoneOffset: (): number => magic120,
});

