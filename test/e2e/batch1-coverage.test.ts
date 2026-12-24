import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';

const Q1: string = `
{"title":"path inputs for filters","cases":[{"input":{"paths":["a"]},"name":"reads files for tac, rev, nl,\
 fold, shuf and strings: tac","tool":"tac","expect":{"before":{"$before":0},"stdoutEquals":"bb\\naa\\n"}},\
{"input":{"paths":["a"]},"name":"reads files for tac, rev, nl, fold, shuf and strings: rev","tool":"rev",\
"expect":{"before":{"$before":1},"stdoutEquals":"aa\\nbb\\n"}},{"input":{"paths":["a"],\
"width":{"$value":0}},"name":"reads files for tac, rev, nl, fold, shuf and strings: nl","tool":"nl",\
"expect":{"before":{"$before":2},"stdoutContains":" 1\\taa"}},{"input":{"paths":["a"],\
"width":{"$value":1}},"name":"reads files for tac, rev, nl, fold, shuf and strings: fold","tool":"fold",\
"expect":{"before":{"$before":3},"stdoutEquals":"a\\na\\nb\\nb\\n"}},{"input":{"paths":["a"]},\
"name":"reads files for tac, rev, nl, fold, shuf and strings: shuf","tool":"shuf",\
"expect":{"before":{"$before":4},"check":{"$check":0}}},{"input":{"paths":["bin"]},"name":"reads files \
for tac, rev, nl, fold, shuf and strings: strings","tool":"strings","expect":{"before":{"$before":5},\
"stdoutEquals":"hello\\nworld\\n"}},{"input":{"paths":["long"]},"name":"encodes and decodes base64 files \
with the default wrap: encode","tool":"base64","expect":{"before":{"$before":6},"check":{"$check":1}}},\
{"input":{"decode":true,"paths":["b64"]},"name":"encodes and decodes base64 files with the default wrap: \
decode","tool":"base64","expect":{"before":{"$before":7},"stdoutEquals":"hello"}},\
{"input":{"paths":["empty"]},"name":"handles empty od output and default paste delimiters: od empty",\
"tool":"od","expect":{"before":{"$before":8},"stdoutEquals":""}},{"input":{"paths":["a","b"]},\
"name":"handles empty od output and default paste delimiters: paste columns","tool":"paste",\
"expect":{"before":{"$before":9},"stdoutEquals":"a\\tb\\n"}},{"input":{"paths":["a","b"],"serial":true},\
"name":"handles empty od output and default paste delimiters: paste serial","tool":"paste",\
"expect":{"before":{"$before":10},"stdoutEquals":"a\\nb\\n"}}]}
`;
const seedA = FIXTURES.one('a', 'aa\nbb\n');
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(seedA, mv('magic5')),
  FIXTURES.one('bin', Buffer.from('hello\0world')),
  FIXTURES.one('long', 'x'.repeat(mv('magic80'))),
  FIXTURES.one('b64', 'aGVsbG8='),
  FIXTURES.one('empty', ''),
  ...repeatHooks(FIXTURES.pair, mv('magic2')),
];
const Q1C: readonly CheckHook[] = [
  (result: DeepReadonly<RunSpecResult<never>>): void => expect(result.result.stdout.toString().trim()
    .split('\n')
    .sort()).toEqual(['aa', 'bb']),
  (result): void => expect(result.result.stdout.toString().split('\n')
    .filter(Boolean)).toHaveLength(mv('magic2')),
];
const Q1V: readonly unknown[] = [mv('magic2'), mv('magic1')];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
