import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
} from '../values.js';
import {
  harness,
  type Row,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import {
  namedKey70,
  namedKey74,
} from '../named-keys.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { lsTool } from '../../src/tools/ls.js';
import { pasteTool } from '../../src/tools/paste.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import type { RunSpecResult } from '../helpers.js';

export const DSL_ROWS_B: readonly Row[] = [
  [
    'reads a paste file without a trailing newline',
    pasteTool,
    { paths: ['raw.txt'] },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await harness.put(
          root,
          'raw.txt',
          'a\nb',
        );
      },
      stdoutEquals: 'a\nb\n',
    },
  ],
  [
    'prefixes grep counts with file names',
    grepTool,
    {
      count: true,
      paths: ['a.txt', 'b.txt'],
      pattern: 'hit',
    },
    { stdoutEquals: 'a.txt:2\nb.txt:0\n' },
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await harness.files(root, { [namedKey70]: 'hit\nhit\n', [namedKey74]: 'miss\n' });
    },
  ],
  [
    'maps a failing parent removal after rmdir -p',
    rmdirTool,
    { parents: true, paths: ['outer/inner'] },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.mkdir(path.join(
          root,
          'outer',
          'inner',
        ), { recursive: true });
        harness.add({
          code: 'EACCES',
          op: 'rmdir',
          path: 'outer',
          skip: magic1,
        });
      },
      error: 'access',
    },
  ],
  [
    'lists recursive subdirectories by their requested path',
    lsTool,
    { paths: ['tree'], recursive: true },
    { stdoutContains: 'tree/sub:' },
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await fs.mkdir(path.join(
        root,
        'tree',
        'sub',
      ), { recursive: true });
      await harness.put(root, path.join(
        'tree',
        'sub',
        'leaf',
      ));
    },
  ],
  [
    'reports a source pipe stage that starts without input bytes',
    pipeTool,
    { stages: [{ args: { content: 'x' }, tool: 'tee' }] },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        const stages: unknown[] = arrayOf(result.result.metadata.stages, 'stages');
        const first: Record<string, unknown> = recordOf(stages[magic0], 'stage');
        expect(numberOf(first.bytesIn)).toBe(magic0);
      },
      stdoutEquals: 'x',
    },
  ],
];
