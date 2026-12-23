import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic0o040755,
  magic0x45,
  magic0x53,
  magic0x61,
  magic1,
  magic1024,
  magic11,
  magic110,
  magic16,
  magic2,
  magic6,
  magic677,
  magic7,
  magic8,
} from '../magic-numbers.js';
import { cpioOffset } from './archive-security-support-decoder-actions.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { splitTool } from '../../src/tools/split.js';

/** Tests mapping a directory member creation failure to an archive error. */
export const dirMemberErrorTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'dir.cpio',
    support.encodeCpio([
      {
        directory: true,
        mode: magic0o040755,
        name: 'dir',
      },
    ]),
  );
  await fs.mkdir(path.join(root, 'out'));
  await fs.writeFile(path.join(root, 'out/dir'), 'blocker');
  await support.run(
    cpioTool,
    {
      archive: 'dir.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
    'exists',
  );
};

const bigSize = (): number => {
  const baseSize: number = magic16 * magic1024 * magic1024;
  const size: number = baseSize + magic1;
  return size;
};

/** Tests creating a member larger than 16 MiB with hexadecimal fields. */
export const bigMemberCreateTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const size: number = bigSize();
  const data: Buffer = Buffer.alloc(size, magic0x61);
  data[magic0] = magic0x53;
  data[size - magic1] = magic0x45;
  await fs.writeFile(path.join(root, 'big'), data);
  await support.run(
    cpioTool,
    {
      archive: 'big.cpio',
      mode: 'create',
      paths: ['big'],
    },
    sb,
  );
  const header: Buffer = (await fs.readFile(path.join(root, 'big.cpio'))).subarray(magic0, magic110);
  expect(header.subarray(cpioOffset(magic6), cpioOffset(magic7)).toString('ascii')).toBe(
    size.toString(magic16).padStart(magic8, '0'),
  );
};

/** Tests extracting the large member and comparing its bytes. */
export const bigMemberRoundTripTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const size: number = bigSize();
  await support.run(
    cpioTool,
    {
      archive: 'big.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  const roundTrip: Buffer = await fs.readFile(path.join(root, 'out/big'));
  expect(roundTrip.length).toBe(size);
  expect(roundTrip[magic0]).toBe(magic0x53);
  expect(roundTrip[size - magic1]).toBe(magic0x45);
};

/** Tests rejecting alphabetic suffix overflow before writing chunks. */
export const alphabeticSuffixTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.writeFile(path.join(root, 'data'), 'x'.repeat(magic677));
  await support.run(
    splitTool,
    {
      bytes: magic1,
      input: 'data',
      prefix: 's',
      suffixLength: magic2,
    },
    sb,
    'invalid',
  );
  expect((await fs.readdir(root)).filter((name: string): boolean => name.startsWith('s'))).toEqual([]);
};

const numericOverflowTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.writeFile(path.join(root, 'small'), 'x'.repeat(magic11));
  await support.run(
    splitTool,
    {
      bytes: magic1,
      input: 'small',
      numeric: true,
      prefix: 'n',
      suffixLength: magic1,
    },
    sb,
    'invalid',
  );
  expect((await fs.readdir(root)).filter((name: string): boolean => name.startsWith('n'))).toEqual([]);
};

const numericOutputTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const numeric = await support.run(
    splitTool,
    {
      bytes: magic2,
      input: 'small',
      numeric: true,
      prefix: 'm',
      suffixLength: magic1,
    },
    sb,
  );
  expect(numeric.result?.metadata.chunks).toBe(magic6);
  const names: string[] = (await fs.readdir(root)).filter((name: string): boolean => name.startsWith('m')).sort();
  expect(names).toHaveLength(magic6);
  expect(names[magic0]).toBe('m0');
  expect(names).toContain('m5');
};

/** Tests numeric suffix overflow and successful numbered output. */
export const numericSuffixTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await numericOverflowTest(fixture);
  await numericOutputTest(fixture);
};
