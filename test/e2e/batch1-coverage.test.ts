import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  magic0,
  magic1,
  magic10,
  magic2,
  magic4,
  magic80,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { base64Tool } from '../../src/tools/base64.js';
import { chownTool } from '../../src/tools/chown.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { dateTool } from '../../src/tools/date.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findmntTool } from '../../src/tools/findmnt.js';
import { foldTool } from '../../src/tools/fold.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { nlTool } from '../../src/tools/nl.js';
import { odTool } from '../../src/tools/od.js';
import { pasteTool } from '../../src/tools/paste.js';
import { psTool } from '../../src/tools/ps.js';
import { revTool } from '../../src/tools/rev.js';
import { shufTool } from '../../src/tools/shuf.js';
import { splitTool } from '../../src/tools/split.js';
import { stringsTool } from '../../src/tools/strings.js';
import { syncTool } from '../../src/tools/sync.js';
import { tacTool } from '../../src/tools/tac.js';

/**
 *
 */
/** @returns A fresh fixture context. */
const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox('fs-batch1-cov-');

const FIXTURES: {
  readonly archive: (context: DeepReadonly<CaseContext>) => Promise<void>;
  readonly one: (
    name: string,
    content: DeepReadonly<string | Buffer>,
  ) => (context: DeepReadonly<CaseContext>) => Promise<void>;
  readonly pair: (context: DeepReadonly<CaseContext>) => Promise<void>;
} = {
  archive: async (context: DeepReadonly<CaseContext>): Promise<void> => {
    await FIXTURES.one('seed', 'x')(context);
    await runSpec(
      cpioTool,
      {
        archive: 'a.cpio',
        input: 'x',
        member: 'm',
        mode: 'create',
      },
      context.sb,
    );
  },
  one:
    (name: string, content: DeepReadonly<string | Buffer>): (context: DeepReadonly<CaseContext>) => Promise<void> =>
      async ({ root }: DeepReadonly<CaseContext>): Promise<void> =>
        await fs.writeFile(path.join(root, name), content),
  pair: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.writeFile(path.join(root, 'a'), 'a\n');
    await fs.writeFile(path.join(root, 'b'), 'b\n');
  },
};

const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [
  [
    'path inputs for filters',
    [
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: tac',
        tacTool,
        { paths: ['a'] },
        { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'bb\naa\n' },
      ),
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: rev',
        revTool,
        { paths: ['a'] },
        { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'aa\nbb\n' },
      ),
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: nl',
        nlTool,
        { paths: ['a'], width: magic2 },
        { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutContains: ' 1\taa' },
      ),
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: fold',
        foldTool,
        { paths: ['a'], width: magic1 },
        { before: FIXTURES.one('a', 'aa\nbb\n'), stdoutEquals: 'a\na\nb\nb\n' },
      ),
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: shuf',
        shufTool,
        { paths: ['a'] },
        {
          before: FIXTURES.one('a', 'aa\nbb\n'),
          check: (result: DeepReadonly<RunSpecResult<never>>): void =>
            expect(result.result.stdout.toString().trim()
              .split('\n')
              .sort()).toEqual(['aa', 'bb']),
        },
      ),
      toolCase(
        'reads files for tac, rev, nl, fold, shuf and strings: strings',
        stringsTool,
        { paths: ['bin'] },
        { before: FIXTURES.one('bin', Buffer.from('hello\0world')), stdoutEquals: 'hello\nworld\n' },
      ),
      toolCase(
        'encodes and decodes base64 files with the default wrap: encode',
        base64Tool,
        { paths: ['long'] },
        {
          before: FIXTURES.one('long', 'x'.repeat(magic80)),
          check: (result): void =>
            expect(result.result.stdout.toString().split('\n')
              .filter(Boolean)).toHaveLength(magic2),
        },
      ),
      toolCase(
        'encodes and decodes base64 files with the default wrap: decode',
        base64Tool,
        { decode: true, paths: ['b64'] },
        { before: FIXTURES.one('b64', 'aGVsbG8='), stdoutEquals: 'hello' },
      ),
      toolCase(
        'handles empty od output and default paste delimiters: od empty',
        odTool,
        { paths: ['empty'] },
        { before: FIXTURES.one('empty', ''), stdoutEquals: '' },
      ),
      toolCase(
        'handles empty od output and default paste delimiters: paste columns',
        pasteTool,
        { paths: ['a', 'b'] },
        { before: FIXTURES.pair, stdoutEquals: 'a\tb\n' },
      ),
      toolCase(
        'handles empty od output and default paste delimiters: paste serial',
        pasteTool,
        { paths: ['a', 'b'], serial: true },
        { before: FIXTURES.pair, stdoutEquals: 'a\nb\n' },
      ),
    ],
  ],
  [
    'option and error branches',
    [
      toolCase(
        'covers date styles, ps misses and chown non-directories: utc date',
        dateTool,
        {
          format: 'date',
          utc: true,
          value: '@0',
        },
        { stdoutContains: '1970' },
      ),
      toolCase(
        'covers date styles, ps misses and chown non-directories: local date',
        dateTool,
        { format: 'date', value: '@0' },
        { check: (result): void => expect(result.result.stdout.toString().length).toBeGreaterThan(magic0) },
      ),
      toolCase(
        'covers date styles, ps misses and chown non-directories: ps miss',
        psTool,
        { command: 'definitely-not-running-xyz' },
        { metadata: { processes: magic0 } },
      ),
      toolCase(
        'covers date styles, ps misses and chown non-directories: chown recursive',
        chownTool,
        {
          paths: ['file'],
          recursive: true,
          uid: process.getuid?.() ?? magic0,
        },
        { before: FIXTURES.one('file', 'x'), metadata: { changed: magic1 } },
      ),
      toolCase(
        'covers mount, split and dd edge paths: mountpoint',
        mountpointTool,
        { paths: ['/'], quiet: true },
        { exitCode: magic0 },
      ),
      toolCase(
        'covers mount, split and dd edge paths: findmnt',
        findmntTool,
        { noHeader: true, paths: ['/tmp'] },
        { check: (result): void => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(magic0) },
      ),
      toolCase(
        'covers mount, split and dd edge paths: split default prefix',
        splitTool,
        { input: 'data', lines: magic1 },
        { before: FIXTURES.one('data', 'a\nb\n'), metadata: { files: ['xaa', 'xab'] } },
      ),
      toolCase(
        'covers mount, split and dd edge paths: split stdin',
        splitTool,
        { lines: magic1, prefix: 'p' },
        { metadata: { chunks: magic2 }, stdin: '1\n2\n' },
      ),
      toolCase(
        'covers mount, split and dd edge paths: dd seek',
        ddTool,
        {
          blockSize: magic2,
          count: magic1,
          input: 'data',
          seek: magic1,
        },
        {
          before: FIXTURES.one('data', 'a\nb\n'),
          check: (result): void => expect(result.result.stdout.subarray(magic0, magic2)).toEqual(Buffer.alloc(magic2)),
        },
      ),
      toolCase(
        'covers mount, split and dd edge paths: dd past end',
        ddTool,
        {
          blockSize: magic4,
          input: 'data',
          skip: magic10,
        },
        { before: FIXTURES.one('data', 'a\nb\n'), metadata: { bytes: magic0 } },
      ),
      toolCase(
        'covers mount, split and dd edge paths: dd missing input',
        ddTool,
        { input: 'missing' },
        'not-found',
      ),
      toolCase(
        'covers default sync and verbose cpio extraction: sync',
        syncTool,
        {},
        { before: FIXTURES.one('seed', 'x'), metadata: { synced: magic1 } },
      ),
      toolCase(
        'covers default sync and verbose cpio extraction: cpio verbose extract',
        cpioTool,
        {
          archive: 'a.cpio',
          directory: 'out',
          mode: 'extract',
          verbose: true,
        },
        { before: FIXTURES.archive, stdoutEquals: 'm\n' },
      ),
    ],
  ],
];

SUITES.forEach((suite: DeepReadonly<readonly [string, readonly ToolCase[]]>): void => {
  defineToolCases(
    suite[magic0],
    setup,
    suite[magic1],
  );
});
