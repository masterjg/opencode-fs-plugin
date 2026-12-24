import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type BeforeHook,
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import type { CaseContext, ToolCase } from '../cases.js';
import { repeatHooks, writeHook } from './batch1-suite.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { seed } from './batch1-branches-support.js';

/** CASES_A branch cases. */
const Q1: string = `
[{"input":{},"name":"handles empty inputs and missing-newline records: tac reads empty stdin",\
"tool":"tac","expect":{"stdin":"","stdoutEquals":""}},{"input":{},"name":"handles empty inputs and \
missing-newline records: shuf reads empty stdin","tool":"shuf","expect":{"stdin":"","stdoutEquals":""}},\
{"input":{"serial":true},"name":"handles empty inputs and missing-newline records: paste serial reads \
empty stdin","tool":"paste","expect":{"stdin":"","stdoutEquals":""}},{"input":{},"name":"handles empty \
inputs and missing-newline records: nl numbers a last line without a newline","tool":"nl",\
"expect":{"stdin":"a","stdoutEquals":"     1\\ta"}},{"input":{"minLength":{"$value":0}},"name":"handles \
empty inputs and missing-newline records: strings drops runs below the minimum length","tool":"strings",\
"expect":{"stdin":"short","stdoutEquals":""}},{"input":{},"name":"handles empty inputs and \
missing-newline records: fold wraps a long line","tool":"fold","expect":{"check":{"$check":0},\
"stdin":{"$value":1}}},{"input":{"spaces":true,"width":{"$value":2}},"name":"handles empty inputs and \
missing-newline records: fold breaks at spaces","tool":"fold","expect":{"stdin":"abcdefgh ij\\n",\
"stdoutEquals":"abc\\ndef\\ngh \\nij\\n"}},{"input":{"bytes":{"$value":3},"input":"empty","prefix":"b"},\
"name":"handles empty inputs and missing-newline records: split an empty file by bytes","tool":"split",\
"expect":{"before":{"$before":0},"metadata":{"chunks":{"$value":4}}}},{"input":{"input":"empty",\
"lines":{"$value":5},"prefix":"l"},"name":"handles empty inputs and missing-newline records: split an \
empty file by lines","tool":"split","expect":{"before":{"$before":1},"metadata":{"chunks":{"$value":4}}}},\
{"input":{"input":"noeol","lines":{"$value":4},"prefix":"n"},"name":"handles empty inputs and \
missing-newline records: split a file without a final newline","tool":"split",\
"expect":{"before":{"$before":2},"metadata":{"chunks":{"$value":5}}}},{"input":{"blockSize":{"$value":5},\
"count":{"$value":4},"input":"data"},"name":"covers dd limits and comm read failures: dd limits the copy \
count","tool":"dd","expect":{"before":{"$before":3},"metadata":{"bytes":{"$value":5}}}},\
{"input":{"blockSize":{"$value":3},"input":"data","output":"empty-out","skip":{"$value":6}},\
"name":"covers dd limits and comm read failures: dd skips past the end","tool":"dd",\
"expect":{"before":{"$before":4},"metadata":{"bytes":{"$value":7}}}},{"input":{"left":"dir",\
"right":"data"},"name":"covers dd limits and comm read failures: comm rejects a directory input",\
"tool":"comm","expect":{"before":{"$before":5},"error":"not-file"}}]
`;
const seedDir = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await writeHook({ data: '0123456789' })({ root, sb });
  await fs.mkdir(path.join(root, 'dir'));
};
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(seed({ empty: '' }), mv('magic2')),
  seed({ noeol: 'a\nb' }),
  ...repeatHooks(seed({ data: '0123456789' }), mv('magic2')),
  seedDir,
];
const Q1C: readonly CheckHook[] = [
  (result): void => expect(result.result.stdout.toString().split('\n')
    .filter(Boolean)).toHaveLength(mv('magic2')),
];
const LONG_LINE: string = `${'x'.repeat(mv('magic90'))}\n`;
const Q1_HEAD: readonly unknown[] = [...[mv('magic10'), LONG_LINE], ...[mv('magic3'), mv('magic4')]];
const Q1_TAIL: readonly unknown[] = [...[mv('magic1'), mv('magic2')], ...[mv('magic5'), mv('magic0')]];
const Q1V: readonly unknown[] = [...Q1_HEAD, ...Q1_TAIL];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_A: readonly ToolCase[] = decodeJsonCases(Q1, Q1H);
