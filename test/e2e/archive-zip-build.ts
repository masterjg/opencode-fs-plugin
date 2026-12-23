import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic0x02014b50,
  magic0x04034b50,
  magic0x05,
  magic0x06,
  magic0x06054b50,
  magic0x4b,
  magic0x50,
  magic1,
  magic10,
  magic12,
  magic16,
  magic2,
  magic20,
  magic22,
  magic30,
  magic4,
  magic46,
  magic6,
  magic8,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import {
  runSpec,
} from '../helpers.js';
import { seedCreate } from './archive-common.js';

export type Context = DeepReadonly<CaseContext>;
type Field = readonly [
  number,
  number,
  number,
];
type Fields = readonly Field[];
type BufferRef = DeepReadonly<Buffer>;
export type Fixture = (context: Context) => Promise<void>;
export type ZipFixtureName = 'gzipKeep' | 'gzipRoundTrip' | 'zipCorrupt' | 'zipEmpty' | 'zipEncrypted' | 'zipOverwrite';

/** Writes numeric fields at fixed offsets. */
const fieldBuffer = (size: number, fields: Fields): Buffer => {
  const buffer: Buffer = Buffer.alloc(size, magic0);
  for (const [
    value,
    offset,
    width,
  ] of fields) {
    if (width === magic4) {
      buffer.writeUInt32LE(value, offset);
    } else {
      buffer.writeUInt16LE(value, offset);
    }
  }
  return buffer;
};

const EMPTY_LOCAL_FIELDS: Fields = [
  [
    magic0x04034b50,
    magic0,
    magic4,
  ],
  [
    magic20,
    magic4,
    magic2,
  ],
];

const EMPTY_CENTRAL_FIELDS: Fields = [
  [
    magic0x02014b50,
    magic0,
    magic4,
  ],
  [
    magic20,
    magic4,
    magic2,
  ],
  [
    magic20,
    magic6,
    magic2,
  ],
];

const EMPTY_END_FIELDS: Fields = [
  [
    magic0x06054b50,
    magic0,
    magic4,
  ],
  [
    magic1,
    magic8,
    magic2,
  ],
  [
    magic1,
    magic10,
    magic2,
  ],
  [
    magic46,
    magic12,
    magic4,
  ],
  [
    magic30,
    magic16,
    magic4,
  ],
];

/** Builds a zip with an empty member name. */
export const emptyNameZip = (): Buffer => Buffer.concat([
  fieldBuffer(magic30, EMPTY_LOCAL_FIELDS),
  fieldBuffer(magic46, EMPTY_CENTRAL_FIELDS),
  fieldBuffer(magic22, EMPTY_END_FIELDS),
]);

/** Finds the central directory offset. */
export const endOfCentralDirectory = (buffer: BufferRef): number => buffer.lastIndexOf(Buffer.from([
  magic0x50,
  magic0x4b,
  magic0x05,
  magic0x06,
]));

/** Copies a buffer and writes one byte. */
export const patched = (buffer: BufferRef, offset: number, value: number): Buffer => {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
};

/** Creates a zip and returns its bytes. */
export const zipBytes = async (root: string, sb: Context['sb'], archive: string): Promise<Buffer> => {
  await seedCreate(
    root,
    sb,
    { alpha: 'a' },
    { input: { archive, paths: ['alpha'] }, spec: zipTool },
  );
  return await fs.readFile(path.join(root, archive));
};

/** Writes a zip and asserts unzip rejects it as an archive I/O error. */
export const expectUnzipIo = async (
  { root, sb }: Context,
  archive: string,
  bytes: BufferRef,
  extra: DeepReadonly<Record<string, unknown>>,
): Promise<void> => {
  await fs.writeFile(path.join(root, archive), bytes);
  await expect(runSpec(
    unzipTool,
    { archive, ...extra },
    sb,
  )).rejects.toMatchObject({ code: 'io' });
};

