import * as fs from 'node:fs/promises';
import {
  arrayOf as arr,
  numberOf as num,
  stringOf as str,
} from '../values.js';
import {
  file as assertFile,
  link as assertLink,
  missing as assertMissing,
  mode as assertMode,
  specialMode as assertSpecialMode,
} from './archive-security-support-assert.js';
import {
  chmodDirectoryNoFollow,
  safeDirectoryMode,
  safeMode,
} from '../../src/core/safe-output.js';
import { expect } from 'vitest';
import type { Handler } from './archive-security-support-suite-model.js';
import { pathExists } from '../helpers.js';
import { resolvePath as rp } from './archive-security-support-suite-resolve.js';

export const expectFile: Handler = async (fx, [pt, ct]) => await assertFile(rp(fx, pt), str(ct));
export const expectMissing: Handler = async (fx, [pt]) => await assertMissing(rp(fx, pt));
export const expectMode: Handler = async (fx, [pt, md]) => await assertMode(rp(fx, pt), num(md));
export const expectLink: Handler = async (fx, [pt, val]) => await assertLink(rp(fx, pt), val !== false);
export const expectSpecial: Handler = async (fx, [pt, md]) => await assertSpecialMode(rp(fx, pt), num(md));
export const expectExists: Handler = async (fx, [pt, val]) => expect(await pathExists(rp(fx, pt))).toBe(val !== false);
export const expectOutsideOriginal: Handler = async fx => await assertFile(fx.outsideFile, 'outside-original');
export const expectLeftovers: Handler = async (fx, [prefix, expected]) => {
  const wanted: readonly string[] = arr(expected).map((entry): string => str(entry))
    .sort();
  const actual: readonly string[] = (await fs.readdir(fx.root))
    .filter((name: string): boolean => name.startsWith(str(prefix)))
    .sort();
  expect(actual).toEqual([...wanted]);
};
export const expectReadDir: Handler = async (fx, [pt, expected]) => {
  const wanted: readonly string[] = arr(expected).map((entry): string => str(entry));
  expect(await fs.readdir(rp(fx, pt))).toEqual([...wanted]);
};
export const expectSafeModes: Handler = (fx, [rows]) => {
  for (const row of arr(rows)) {
    const [
      kind,
      value,
      mask,
      expected,
    ] = arr(row);
    const actual: number = str(kind) === 'dir'
      ? safeDirectoryMode(num(value), num(mask))
      : safeMode(num(value), num(mask));
    expect(actual).toBe(num(expected));
  }
  expect(fx.root).not.toBe('');
};
export const expectChmodReject: Handler = async (fx, [pt, md]) => {
  await expect(chmodDirectoryNoFollow(rp(fx, pt), num(md))).rejects.toBeInstanceOf(Error);
};
export const expectChmodCode: Handler = async (fx, [pt, payload]) => {
  const [md, code] = arr(payload);
  await expect(chmodDirectoryNoFollow(rp(fx, pt), num(md)))
    .rejects.toMatchObject({ code: str(code) });
};
