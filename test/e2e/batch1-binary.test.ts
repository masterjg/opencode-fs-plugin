import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  magic0,
  magic0x0d,
  magic0x1f,
  magic0x45,
  magic0x46,
  magic0x47,
  magic0x4c,
  magic0x4e,
  magic0x50,
  magic0x7f,
  magic0x89,
  magic0x8b,
  magic0xfe,
  magic0xff,
  magic1,
  magic2,
  magic255,
  magic257,
  magic300,
  magic4,
  magic8,
} from '../magic-numbers.js';
import { base64Tool } from '../../src/tools/base64.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { fileTool } from '../../src/tools/file.js';
import { makeSandbox } from '../helpers.js';
import { odTool } from '../../src/tools/od.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { stringsTool } from '../../src/tools/strings.js';

/**
 * Creates an empty sandbox.
 *
 * @returns The sandbox and its root.
 */
const setup: () => Promise<{ root: string; sb: Sandbox }> = async (): Promise<{ root: string; sb: Sandbox }> =>
  await makeSandbox('fs-batch1-binary-');

/**
 * Writes the file-identification fixtures.
 *
 * @param root - Sandbox root.
 */
const seedFormats = async function seedFormats(root: string): Promise<void> {
  await fs.writeFile(path.join(root, 'empty'), '');
  await fs.writeFile(path.join(root, 'ascii'), 'hello\n');
  await fs.writeFile(path.join(root, 'utf8'), 'héllo\n');
  await fs.writeFile(path.join(root, 'png'), Buffer.from([
    magic0x89,
    magic0x50,
    magic0x4e,
    magic0x47,
    magic0x0d,
  ]));
  await fs.writeFile(path.join(root, 'elf'), Buffer.from([
    magic0x7f,
    magic0x45,
    magic0x4c,
    magic0x46,
    magic2,
  ]));
  await fs.writeFile(path.join(root, 'gzip'), Buffer.from([
    magic0x1f,
    magic0x8b,
    magic8,
  ]));
  await fs.writeFile(path.join(root, 'data'), Buffer.from([
    magic0,
    magic1,
    magic2,
    magic0xff,
  ]));
  await fs.writeFile(path.join(root, 'invalid'), Buffer.from([magic0xff, magic0xfe]));
  const tar: Buffer = Buffer.alloc(magic300);
  tar.write(
    'ustar',
    magic257,
    'latin1',
  );
  await fs.writeFile(path.join(root, 'tar'), tar);
};

const FORMATS: readonly string[] = [
  'empty',
  'ascii',
  'utf8',
  'png',
  'elf',
  'gzip',
  'data',
  'invalid',
  'tar',
];

defineToolCases('binary tool cases', setup, [
  toolCase(
    'detects common formats and text',
    fileTool,
    { paths: FORMATS },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seedFormats(root),
      check: (result): void => {
        const out: string = result.result.stdout.toString();
        expect(out).toContain('empty: empty');
        expect(out.split('\n')).toContain('ascii: ASCII text');
        expect(out).toMatch(/utf8: UTF-8 Unicode text/u);
        expect(out).toContain('png: PNG image data');
        expect(out.split('\n')).toContain('elf: ELF executable');
        expect(out).toMatch(/gzip: gzip compressed data/u);
        expect(out).toContain('data: data');
        expect(out.split('\n')).toContain('invalid: data');
        expect(out).toMatch(/tar: POSIX tar archive/u);
      },
    },
  ),
  toolCase(
    'prints MIME types',
    fileTool,
    { mime: true, paths: ['png'] },
    { before: async ({ root }): Promise<void> => await seedFormats(root), stdoutEquals: 'png: image/png\n' },
  ),
  toolCase(
    'rejects a missing path',
    fileTool,
    { paths: ['missing'] },
    'not-found',
  ),
  toolCase(
    'rejects a directory',
    fileTool,
    { paths: ['.'] },
    'not-file',
  ),
  toolCase(
    'encodes without wrapping',
    base64Tool,
    { wrap: magic0 },
    { stdin: 'hello', stdoutEquals: 'aGVsbG8=\n' },
  ),
  toolCase(
    'wraps encoded output',
    base64Tool,
    { wrap: magic4 },
    { stdin: 'hello', stdoutEquals: 'aGVs\nbG8=\n' },
  ),
  toolCase(
    'decodes',
    base64Tool,
    { decode: true },
    { stdin: 'aGVsbG8=\n', stdoutEquals: 'hello' },
  ),
  toolCase(
    'ignores garbage while decoding',
    base64Tool,
    { decode: true, ignoreGarbage: true },
    { stdin: 'aG Vs!bG8=', stdoutEquals: 'hello' },
  ),
  toolCase(
    'decodes binary',
    base64Tool,
    { decode: true },
    {
      check: (result): void => {
        expect([...result.result.stdout]).toEqual([
          magic0,
          magic1,
          magic255,
        ]);
      },
      stdin: Buffer.from([
        magic0,
        magic1,
        magic255,
      ]).toString('base64'),
    },
  ),
  toolCase(
    'rejects non-base64 characters',
    base64Tool,
    { decode: true },
    { error: 'invalid', stdin: '!!!!' },
  ),
  toolCase(
    'rejects a truncated length',
    base64Tool,
    { decode: true },
    { error: 'invalid', stdin: 'a' },
  ),
  toolCase(
    'dumps hex with offsets',
    odTool,
    { paths: ['data'], width: magic4 },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'data'), 'hello\n');
      },
      check: (result): void => {
        const out: string = result.result.stdout.toString();
        expect(out).toMatch(/00000000: 6865 6c6c\s+hell/u);
        expect(out).toContain('00000004: 6f0a');
      },
    },
  ),
  toolCase(
    'slices the dump',
    odTool,
    {
      length: magic2,
      offset: magic1,
      paths: ['data'],
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'data'), 'hello\n');
      },
      stdoutContains: '656c',
    },
  ),
  toolCase(
    'filters printable runs',
    stringsTool,
    {},
    { stdin: 'abc\0hello world\0xy', stdoutEquals: 'hello world\n' },
  ),
  toolCase(
    'honors the minimum run length',
    stringsTool,
    { minLength: magic2 },
    { stdin: 'abc\0hello\0', stdoutEquals: 'abc\nhello\n' },
  ),
]);
