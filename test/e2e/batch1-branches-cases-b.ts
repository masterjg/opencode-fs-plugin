import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arHeader,
  cpioEntry,
  expectUptime,
  FAKE_DATE,
  seed,
  seedArchive,
} from './batch1-branches-support.js';
import {
  type CaseContext,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  dateTool,
  localIso,
} from '../../src/tools/date.js';
import {
  magic0,
  magic0x20,
  magic1,
  magic110,
  magic99,
} from '../magic-numbers.js';
import {
  namedKey146,
  namedKey163,
  namedKey76,
} from '../named-keys.js';
import { arTool } from '../../src/tools/ar.js';
import { commTool } from '../../src/tools/comm.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findmntTool } from '../../src/tools/findmnt.js';
import { runSpec } from '../helpers.js';

/** CASES_B branch cases. */
export const CASES_B: readonly ToolCase[] = [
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
