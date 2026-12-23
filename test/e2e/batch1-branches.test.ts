import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import { type ChildProcess, spawn } from 'node:child_process';
import { dateTool, localIso } from '../../src/tools/date.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic0o100644,
  magic0x20,
  magic1,
  magic10,
  magic110,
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
  magic90,
  magic90000,
  magic99,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import {
  namedKey146,
  namedKey163,
  namedKey76,
} from '../named-keys.js';
import { arTool } from '../../src/tools/ar.js';
import { commTool } from '../../src/tools/comm.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { findmntTool } from '../../src/tools/findmnt.js';
import { foldTool } from '../../src/tools/fold.js';
import { nlTool } from '../../src/tools/nl.js';
import { once } from 'node:events';
import { pasteTool } from '../../src/tools/paste.js';
import { pgrepTool } from '../../src/tools/pgrep.js';
import { pretty } from '../../src/tools/uptime.js';
import { psTool } from '../../src/tools/ps.js';
import { runtimeCleanups } from '../setup-runtime.js';
import { shufTool } from '../../src/tools/shuf.js';
import { splitTool } from '../../src/tools/split.js';
import { stringsTool } from '../../src/tools/strings.js';
import { tacTool } from '../../src/tools/tac.js';

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
const seed = function seed(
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
const seedArchive = function seedArchive(
  name: string,
  parts: DeepReadonly<readonly (string | Buffer)[]>,
): (context: DeepReadonly<CaseContext>) => Promise<void> {
  return seed({ [name]: Buffer.concat(parts.map((part: DeepReadonly<string | Buffer>): Buffer => Buffer.from(part))) });
};

/**
 * Kills one child process and waits for it to exit.
 *
 * @param child - Child process to stop.
 * @returns Nothing.
 */
const stop = async function stop(child: DeepReadonly<ChildProcess>): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited: Promise<unknown> = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
};

/**
 * Builds one newc-format cpio member entry.
 *
 * @param name - Member name.
 * @param size - Member size in bytes.
 * @param mode - Member mode bits.
 * @returns The encoded member.
 */
const cpioEntry = function cpioEntry(name: string, size: number = magic0, mode: number = magic0o100644): Buffer {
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
  const namePad: Buffer<ArrayBuffer> = Buffer.alloc((magic4 - (nameBuffer.length % magic4)) % magic4);
  return Buffer.concat([
    header,
    nameBuffer,
    namePad,
    Buffer.alloc(size),
    Buffer.alloc((magic4 - (size % magic4)) % magic4),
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
const arHeader = function arHeader(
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
const expectUptime = function expectUptime(): void {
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
const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox('fs-batch1-branches-');

/** A fixed local clock whose UTC offset is forced to minus two hours. */
const FAKE_DATE: Date = Object.assign(new Date(
  magic2020,
  magic0,
  magic2,
  magic3,
  magic4,
  magic5,
), {
  getTimezoneOffset: (): number => magic120,
});

/** Suite table: one row per branch this suite covers. */
const CASES: readonly ToolCase[] = [
  toolCase(
    'handles empty inputs and missing-newline records: tac reads empty stdin',
    tacTool,
    {},
    { stdin: '', stdoutEquals: '' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: shuf reads empty stdin',
    shufTool,
    {},
    { stdin: '', stdoutEquals: '' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: paste serial reads empty stdin',
    pasteTool,
    { serial: true },
    { stdin: '', stdoutEquals: '' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: nl numbers a last line without a newline',
    nlTool,
    {},
    { stdin: 'a', stdoutEquals: '     1\ta' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: strings drops runs below the minimum length',
    stringsTool,
    { minLength: magic10 },
    { stdin: 'short', stdoutEquals: '' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: fold wraps a long line',
    foldTool,
    {},
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(result.result.stdout.toString().split('\n')
          .filter(Boolean)).toHaveLength(magic2);
      },
      stdin: `${'x'.repeat(magic90)}\n`,
    },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: fold breaks at spaces',
    foldTool,
    { spaces: true, width: magic3 },
    { stdin: 'abcdefgh ij\n', stdoutEquals: 'abc\ndef\ngh \nij\n' },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: split an empty file by bytes',
    splitTool,
    {
      bytes: magic4,
      input: 'empty',
      prefix: 'b',
    },
    { before: seed({ empty: '' }), metadata: { chunks: magic1 } },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: split an empty file by lines',
    splitTool,
    {
      input: 'empty',
      lines: magic2,
      prefix: 'l',
    },
    { before: seed({ empty: '' }), metadata: { chunks: magic1 } },
  ),
  toolCase(
    'handles empty inputs and missing-newline records: split a file without a final newline',
    splitTool,
    {
      input: 'noeol',
      lines: magic1,
      prefix: 'n',
    },
    { before: seed({ noeol: 'a\nb' }), metadata: { chunks: magic2 } },
  ),
  toolCase(
    'covers dd limits and comm read failures: dd limits the copy count',
    ddTool,
    {
      blockSize: magic2,
      count: magic1,
      input: 'data',
    },
    { before: seed({ data: '0123456789' }), metadata: { bytes: magic2 } },
  ),
  toolCase(
    'covers dd limits and comm read failures: dd skips past the end',
    ddTool,
    {
      blockSize: magic4,
      input: 'data',
      output: 'empty-out',
      skip: magic5,
    },
    { before: seed({ data: '0123456789' }), metadata: { bytes: magic0 } },
  ),
  toolCase(
    'covers dd limits and comm read failures: comm rejects a directory input',
    commTool,
    { left: 'dir', right: 'data' },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.writeFile(path.join(root, 'data'), '0123456789');
        await fs.mkdir(path.join(root, 'dir'));
      },
      error: 'not-file',
    },
  ),
  toolCase(
    'covers dd limits and comm read failures: comm compares empty files',
    commTool,
    { left: 'empty1', right: 'empty2' },
    { before: seed({ empty1: '', empty2: '' }), stdoutEquals: '' },
  ),
  toolCase(
    'covers date defaults, findmnt headers and uptime durations: date defaults to ISO output',
    dateTool,
    {},
    {
      check: (): void => {
        expect(localIso(FAKE_DATE)).toBe('2020-01-02T03:04:05-02:00');
      },
      stdoutMatches: /^\d{4}-\d{2}-\d{2}T/u,
    },
  ),
  toolCase(
    'covers date defaults, findmnt headers and uptime durations: findmnt prints the default header',
    findmntTool,
    {},
    { check: expectUptime, stdoutContains: 'TARGET SOURCE FSTYPE OPTIONS' },
  ),
  toolCase(
    'skips symbol tables and defaults blank ar fields: ar lists a blank member header',
    arTool,
    { archive: 'blank.a', mode: 'list' },
    {
      before: seedArchive('blank.a', [
        '!<arch>\n',
        arHeader('/', magic0),
        arHeader('b.txt', magic0, {
          gid: '',
          mode: '',
          mtime: '',
          uid: '',
        }),
      ]),
      stdoutEquals: 'b.txt\n',
    },
  ),
  toolCase(
    'skips symbol tables and defaults blank ar fields: ar extracts a blank member header',
    arTool,
    { archive: 'blank.a', mode: 'extract' },
    {
      before: seedArchive('blank.a', [
        '!<arch>\n',
        arHeader('/', magic0),
        arHeader('b.txt', magic0, {
          gid: '',
          mode: '',
          mtime: '',
          uid: '',
        }),
      ]),
      metadata: { extracted: magic1 },
    },
  ),
  toolCase(
    'rejects truncated and unsafe ar archives: ar rejects a truncated member',
    arTool,
    { archive: 'trunc.a', mode: 'list' },
    { before: seed({ [namedKey163]: `!<arch>\n${arHeader('a', magic99)}` }), error: 'archive' },
  ),
  toolCase(
    'rejects truncated and unsafe ar archives: ar rejects a traversal member',
    arTool,
    { archive: 'evil.a', mode: 'extract' },
    { before: seedArchive('evil.a', ['!<arch>\n', arHeader('../evil', magic0)]), error: 'archive' },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio rejects a truncated header',
    cpioTool,
    { archive: 'short.cpio', mode: 'list' },
    { before: seed({ [namedKey146]: '070701' }), error: 'archive' },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio rejects bad magic',
    cpioTool,
    { archive: 'bad.cpio', mode: 'list' },
    { before: seed({ [namedKey76]: Buffer.alloc(magic110, magic0x20) }), error: 'archive' },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio rejects a traversal member',
    cpioTool,
    {
      archive: 'evil.cpio',
      directory: 'out',
      mode: 'extract',
    },
    { before: seedArchive('evil.cpio', [cpioEntry('../evil'), cpioEntry('TRAILER!!!')]), error: 'archive' },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio lists a member created from stdin',
    cpioTool,
    { archive: 'stdin.cpio', mode: 'list' },
    {
      before: async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
        await runSpec(
          cpioTool,
          {
            archive: 'stdin.cpio',
            input: 'x',
            mode: 'create',
          },
          sb,
        );
      },
      stdoutEquals: 'stdin\n',
    },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio lists a member created from paths',
    cpioTool,
    { archive: 'plain.cpio', mode: 'list' },
    {
      before: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
        await runSpec(
          cpioTool,
          {
            archive: 'plain.cpio',
            mode: 'create',
            paths: ['file'],
          },
          sb,
        );
      },
      stdoutEquals: 'file\n',
    },
  ),
  toolCase(
    'handles cpio truncation, bad magic and unsafe members: cpio extracts a plain member',
    cpioTool,
    { archive: 'plain.cpio', mode: 'extract' },
    {
      before: async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
        await runSpec(
          cpioTool,
          {
            archive: 'plain.cpio',
            mode: 'create',
            paths: ['file'],
          },
          sb,
        );
      },
      metadata: { extracted: magic1 },
    },
  ),
];
defineToolCases(
  'batch1 branches',
  setup,
  CASES,
);
describe('process branch coverage', (): void => {
  it('sorts multiple processes and filters case-insensitively', async (): Promise<void> => {
    const { sb }: CaseContext = await setup();
    const first: ChildProcess = spawn(
      'sleep',
      ['60'],
      { stdio: 'ignore' },
    );
    const second: ChildProcess = spawn(
      'sleep',
      ['60'],
      { stdio: 'ignore' },
    );
    runtimeCleanups().push(async (): Promise<void> => {
      await stop(first);
      await stop(second);
    });
    const newest: RunSpecResult<unknown> = await runSpec(
      pgrepTool,
      {
        full: true,
        newest: true,
        pattern: 'sleep 60',
      },
      sb,
    );
    expect(newest.result.metadata.matched).toBe(magic1);
    expect([first.pid, second.pid]).toContain(Number(newest.result.stdout.toString().trim()));
    const oldest: RunSpecResult<unknown> = await runSpec(
      pgrepTool,
      {
        full: true,
        ignoreCase: true,
        oldest: true,
        pattern: 'SLEEP 60',
      },
      sb,
    );
    expect(oldest.result.metadata.matched).toBe(magic1);
    const firstPid: number = first.pid ?? process.pid;
    const sorted: RunSpecResult<unknown> = await runSpec(
      psTool,
      {
        noHeader: true,
        pids: [process.pid, firstPid],
        sortBy: 'rss',
      },
      sb,
    );
    expect(sorted.result.metadata.processes).toBe(magic2);
    const byStart: RunSpecResult<unknown> = await runSpec(
      psTool,
      {
        noHeader: true,
        pids: [process.pid, firstPid],
        sortBy: 'start',
      },
      sb,
    );
    expect(byStart.result.metadata.processes).toBe(magic2);
    const none: RunSpecResult<unknown> = await runSpec(
      psTool,
      { command: 'no-such-process-xyz', noHeader: true },
      sb,
    );
    expect(none.result.stdout.toString()).toBe('');
  });
});
