import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  FORMATS,
  seedFormats,
  setup,
} from './batch1-binary-support.js';
import {
  magic0,
  magic1,
  magic255,
  magic4,
} from '../magic-numbers.js';
import { base64Tool } from '../../src/tools/base64.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { fileTool } from '../../src/tools/file.js';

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
]);
