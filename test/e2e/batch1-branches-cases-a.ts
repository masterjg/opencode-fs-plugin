import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  magic0,
  magic1,
  magic10,
  magic2,
  magic3,
  magic4,
  magic5,
  magic90,
} from '../magic-numbers.js';
import { commTool } from '../../src/tools/comm.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { foldTool } from '../../src/tools/fold.js';
import { nlTool } from '../../src/tools/nl.js';
import { pasteTool } from '../../src/tools/paste.js';
import type { RunSpecResult } from '../helpers.js';
import { seed } from './batch1-branches-support.js';
import { shufTool } from '../../src/tools/shuf.js';
import { splitTool } from '../../src/tools/split.js';
import { stringsTool } from '../../src/tools/strings.js';
import { tacTool } from '../../src/tools/tac.js';

/** CASES_A branch cases. */
export const CASES_A: readonly ToolCase[] = [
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
];
