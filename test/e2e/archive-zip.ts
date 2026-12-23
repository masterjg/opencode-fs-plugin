import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  bufferStream,
  pathExists,
  runSpec,
} from '../helpers.js';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  magic0,
  magic0x01,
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
  magic3,
  magic30,
  magic4,
  magic46,
  magic5,
  magic6,
  magic8,
} from '../magic-numbers.js';
import { seed, seedCreate } from './archive-common.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';

type Context = DeepReadonly<CaseContext>;
type Field = readonly [
  number,
  number,
  number,
];
type Fields = readonly Field[];
type BufferRef = DeepReadonly<Buffer>;
type Fixture = (context: Context) => Promise<void>;
type ZipFixtureName = 'gzipKeep' | 'gzipRoundTrip' | 'zipCorrupt' | 'zipEmpty' | 'zipEncrypted' | 'zipOverwrite';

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

/** Builds a zip with an empty member name. */
const emptyNameZip = (): Buffer =>
  Buffer.concat([
    fieldBuffer(magic30, [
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
    ]),
    fieldBuffer(magic46, [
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
    ]),
    fieldBuffer(magic22, [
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
    ]),
  ]);

/** Finds the central directory offset. */
const endOfCentralDirectory = (buffer: BufferRef): number =>
  buffer.lastIndexOf(Buffer.from([
    magic0x50,
    magic0x4b,
    magic0x05,
    magic0x06,
  ]));

/** Copies a buffer and writes one byte. */
const patched = (buffer: BufferRef, offset: number, value: number): Buffer => {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
};

/** Creates a zip and returns its bytes. */
const zipBytes = async (root: string, sb: Context['sb'], archive: string): Promise<Buffer> => {
  await seedCreate(
    root,
    sb,
    { a: 'a' },
    { input: { archive, paths: ['a'] }, spec: zipTool },
  );
  return await fs.readFile(path.join(root, archive));
};

/** Writes a zip and asserts unzip rejects it as an archive I/O error. */
const expectUnzipIo = async (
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

const ZIP_FIXTURE_ROWS: readonly (readonly [ZipFixtureName, Fixture])[] = [
  [
    'gzipKeep',
    async ({ root, sb }: Context): Promise<void> => {
      await seedCreate(
        root,
        sb,
        { a: 'hello' },
        { input: { keep: true, paths: ['a'] }, spec: gzipTool },
      );
      expect(await pathExists(path.join(root, 'a'))).toBe(true);
      await expect(runSpec(
        gzipTool,
        { paths: ['a'] },
        sb,
      )).rejects.toMatchObject({ code: 'exists' });
      await runSpec(
        gzipTool,
        {
          force: true,
          paths: ['a'],
          stdout: true,
        },
        sb,
      );
      await expect(runSpec(
        gunzipTool,
        { paths: ['a'] },
        sb,
      )).rejects.toMatchObject({ code: 'invalid' });
    },
  ],
  [
    'gzipRoundTrip',
    async ({ root, sb }: Context): Promise<void> => {
      await seed(root, { a: 'hello' });
      await runSpec(
        gzipTool,
        { paths: ['a'] },
        sb,
      );
      expect(await pathExists(path.join(root, 'a'))).toBe(false);
      expect(await pathExists(path.join(root, 'a.gz'))).toBe(true);
      await runSpec(
        gunzipTool,
        { paths: ['a.gz'] },
        sb,
      );
      expect(await fs.readFile(path.join(root, 'a'), 'utf8')).toBe('hello');
      expect(await pathExists(path.join(root, 'a.gz'))).toBe(false);
      await seed(root, { b: 'hello' });
      await runSpec(
        gzipTool,
        { paths: ['b'] },
        sb,
      );
      const fileStdout = await runSpec(
        gunzipTool,
        { paths: ['b.gz'], stdout: true },
        sb,
      );
      expect(fileStdout.result.stdout.toString()).toBe('hello');
      await fs.rm(path.join(root, 'b.gz'));
      const compressed = await runSpec(
        gzipTool,
        { stdout: true },
        sb,
        { stdin: bufferStream('hello') },
      );
      expect(compressed.result.stdout.length).toBeGreaterThan(magic0);
      const decompressed = await runSpec(gunzipTool, { stdout: true }, sb, {
        stdin: bufferStream(compressed.result.stdout),
      });
      expect(decompressed.result.stdout.toString()).toBe('hello');
    },
  ],
  [
    'zipCorrupt',
    async ({ root, sb }: Context): Promise<void> => {
      const good: Buffer = await zipBytes(
        root,
        sb,
        'good.zip',
      );
      await expectUnzipIo(
        { root, sb },
        'corrupt.zip',
        patched(
          good,
          good.readUInt32LE(endOfCentralDirectory(good) + magic16),
          magic0,
        ),
        { mode: 'list' },
      );
    },
  ],
  [
    'zipEmpty',
    async ({ root, sb }: Context): Promise<void> => {
      await fs.writeFile(path.join(root, 'empty.zip'), emptyNameZip());
      const result = await runSpec(
        unzipTool,
        { archive: 'empty.zip', directory: 'out' },
        sb,
      );
      expect(result.result.metadata.members).toEqual([]);
      expect(await pathExists(path.join(root, 'out'))).toBe(true);
    },
  ],
  [
    'zipEncrypted',
    async ({ root, sb }: Context): Promise<void> => {
      const plain: Buffer = await zipBytes(
        root,
        sb,
        'plain.zip',
      );
      const flags: number = plain.readUInt32LE(endOfCentralDirectory(plain) + magic16) + magic8;
      const encrypted: Buffer = patched(
        patched(
          plain,
          magic6,
          magic0x01,
        ),
        flags,
        magic0x01,
      );
      await expectUnzipIo(
        { root, sb },
        'encrypted.zip',
        encrypted,
        { directory: 'out' },
      );
    },
  ],
  [
    'zipOverwrite',
    async ({ root, sb }: Context): Promise<void> => {
      await seedCreate(
        root,
        sb,
        { a: 'a' },
        { input: { archive: 'a.zip', paths: ['a'] }, spec: zipTool },
      );
      await fs.mkdir(path.join(root, 'out'), { recursive: true });
      await fs.writeFile(path.join(root, 'out/a'), 'old');
      await expect(runSpec(
        unzipTool,
        { archive: 'a.zip', directory: 'out' },
        sb,
      )).rejects.toMatchObject({
        code: 'exists',
      });
      await runSpec(
        unzipTool,
        {
          archive: 'a.zip',
          directory: 'out',
          overwrite: true,
        },
        sb,
      );
      expect(await fs.readFile(path.join(root, 'out/a'), 'utf8')).toBe('a');
      await runSpec(
        unzipTool,
        {
          archive: 'a.zip',
          directory: 'out',
          noOverwrite: true,
        },
        sb,
      );
    },
  ],
];

const fixtureAt = (index: number): Fixture => {
  const row = ZIP_FIXTURE_ROWS[index];
  if (row === NO_VALUE) {
    throw new Error('missing zip fixture');
  }
  const [, fixture] = row;
  return fixture;
};

/** Checked archive and compression fixtures keyed by fixture name. */
export const zipFixtures: Readonly<Record<ZipFixtureName, Fixture>> = {
  gzipKeep: fixtureAt(magic0),
  gzipRoundTrip: fixtureAt(magic1),
  zipCorrupt: fixtureAt(magic2),
  zipEmpty: fixtureAt(magic3),
  zipEncrypted: fixtureAt(magic4),
  zipOverwrite: fixtureAt(magic5),
};
