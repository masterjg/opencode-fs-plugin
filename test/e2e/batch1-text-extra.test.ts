import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  outputLines,
  seed,
  setup,
} from './batch1-text-support.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { wrap } from '../../src/tools/fold.js';

const Q1: string = `
{"title":"split, shuf and fold","cases":[{"input":{"input":"data","lines":{"$value":0},"prefix":"part"},\
"name":"splits by lines and bytes with suffixes","tool":"split","expect":{"before":{"$before":0},\
"check":{"$check":0}}},{"input":{"additionalSuffix":".chunk","bytes":{"$value":1},"input":"data",\
"numeric":true,"prefix":"b","suffixLength":{"$value":0}},"name":"splits a file by bytes with numeric \
suffixes","tool":"split","expect":{"before":{"$before":1},"file":{"content":"a\\nb","path":"b00.chunk"},\
"metadata":{"chunks":{"$value":0}}}},{"input":{"input":"data"},"name":"rejects a split without a size",\
"tool":"split","expect":"invalid"},{"input":{"bytes":{"$value":0},"lines":{"$value":2}},"name":"rejects a \
split with both lines and bytes","tool":"split","expect":"invalid"},{"input":{},"name":"shuffles records \
and honors headCount","tool":"shuf","expect":{"check":{"$check":1},"stdin":"a\\nb\\nc\\n"}},\
{"input":{"headCount":{"$value":0}},"name":"limits output to headCount records","tool":"shuf",\
"expect":{"check":{"$check":2},"stdin":"a\\nb\\nc\\n"}},{"input":{"zeroTerminated":true},"name":"shuffles \
zero-terminated records","tool":"shuf","expect":{"check":{"$check":3},"stdin":"a\\u0000b\\u0000"}},\
{"input":{},"name":"shuffles unterminated records","tool":"shuf","expect":{"check":{"$check":4},\
"stdin":"a\\nb"}},{"input":{"width":{"$value":3}},"name":"folds lines by width and spaces","tool":"fold",\
"expect":{"stdin":"abcdefg\\n","stdoutEquals":"abcde\\nfg\\n"}},{"input":{"spaces":true,\
"width":{"$value":3}},"name":"folds at spaces","tool":"fold","expect":{"check":{"$check":5},\
"stdin":"hello world\\n","stdoutEquals":"hello \\nworld\\n"}}]}
`;
const seedData = seed({ data: 'a\nb\nc\n' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedData, mv('magic2'))];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result.result.metadata.files).toEqual(['partaa', 'partab']);
    expect(await fs.readFile(path.join(root, 'partaa'), 'utf8')).toBe('a\nb\n');
    expect(await fs.readFile(path.join(root, 'partab'), 'utf8')).toBe('c\n');
  },
  (result): void => {
    expect(outputLines(result).sort()).toEqual([
      'a',
      'b',
      'c',
    ]);
  },
  (result): void => {
    expect(outputLines(result)).toHaveLength(mv('magic2'));
  },
  (result): void => {
    expect(result.result.stdout.toString().replaceAll('\0', '')
      .trim()
      .split('')
      .sort()).toEqual(['a', 'b']);
  },
  (result): void => {
    expect(outputLines(result).sort()
      .join(',')).toBe('a,b');
  },
  (): void => {
    expect(wrap(
      '',
      mv('magic4'),
      false,
    )).toEqual(['']);
  },
];
const Q1V: readonly unknown[] = [...[mv('magic2'), mv('magic3')], ...[mv('magic1'), mv('magic5')]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
