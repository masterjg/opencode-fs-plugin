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
  row,
} from './tool-fault-mapping-harness.js';
import { namedKey70, namedKey74 } from '../named-keys.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { lsTool } from '../../src/tools/ls.js';
import { mv } from '../magic-numbers.js';
import { pasteTool } from '../../src/tools/paste.js';
import { pipeTool } from '../../src/tools/pipe.js';
import type { Prepare } from './tool-fault-mapping-row-types.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import type { RunSpecResult } from '../helpers.js';
import { seedFor } from './tool-fault-mapping-failures.js';

const PASTE_INPUT = { paths: ['raw.txt'] };
const GREP_COUNT_INPUT = { ...{ count: true, paths: ['a.txt', 'b.txt'] }, ...{ pattern: 'hit' } };
const TREE_INPUT = { paths: ['tree'], recursive: true };
const RMDIR_PARENT_INPUT = { parents: true, paths: ['outer/inner'] };
const PIPE_INPUT = { stages: [{ args: { content: 'x' }, tool: 'tee' }] };
const TREE_EXPECT = { stdoutContains: 'tree/sub:' };

const preparePaste: Prepare = async ({ root }): Promise<void> => {
  await seedFor(root)([['raw.txt', 'a\nb']]);
};

const prepareGrepCount = async function prepareGrepCount({ root }: DeepReadonly<CaseContext>): Promise<void> {
  await harness.files(root, { [namedKey70]: 'hit\nhit\n', [namedKey74]: 'miss\n' });
};

const prepareRmdirParent = async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.mkdir(path.join(root, 'outer/inner'), { recursive: true });
  const parent: string = 'outer';
  harness.addFault(
    'rmdir',
    parent,
    'EACCES',
    mv('magic1'),
  );
};

const prepareTree: Prepare = async ({ root }) => {
  const leafDir: string = path.join(root, 'tree/sub');
  await fs.mkdir(leafDir, { recursive: true });
  await harness.put(root, 'tree/sub/leaf');
};

const checkPipe = function checkPipe(result: DeepReadonly<RunSpecResult<never>>): void {
  const stages: unknown[] = arrayOf(result.result.metadata.stages, 'stages');
  const first: Record<string, unknown> = recordOf(stages[mv('magic0')], 'stage');
  expect(numberOf(first.bytesIn)).toBe(mv('magic0'));
};

const RMDIR_EXPECT = { ...{ before: prepareRmdirParent }, ...{ error: 'access' } };
const PIPE_EXPECT = { ...{ check: checkPipe }, ...{ stdoutEquals: 'x' } };
const GREP_COUNT_EXPECT = { ...{ stdoutEquals: 'a.txt:2\nb.txt:0\n' } };

export const DSL_ROWS_B: Row[] = [
  [
    'reads a paste file without a trailing newline',
    pasteTool,
    PASTE_INPUT,
    { stdoutEquals: 'a\nb\n' },
    preparePaste,
  ],
  [
    'prefixes grep counts with file names',
    grepTool,
    GREP_COUNT_INPUT,
    GREP_COUNT_EXPECT,
    prepareGrepCount,
  ],
  [
    'maps a failing parent removal after rmdir -p',
    rmdirTool,
    RMDIR_PARENT_INPUT,
    RMDIR_EXPECT,
  ],
  [
    'lists recursive subdirectories by their requested path',
    lsTool,
    { ...TREE_INPUT },
    TREE_EXPECT,
    prepareTree,
  ],
  row(
    'reports a source pipe stage that starts without input bytes',
    pipeTool,
    PIPE_INPUT,
    PIPE_EXPECT,
  ),
];
