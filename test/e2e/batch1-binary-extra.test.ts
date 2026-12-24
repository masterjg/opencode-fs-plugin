import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  defineBatchSuite,
  repeatHooks,
  writeHook,
} from './batch1-suite.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { setup } from './batch1-binary-support.js';

const Q1: string = `
{"title":"binary tool cases","cases":[{"input":{"paths":["data"],"width":{"$value":0}},"name":"dumps hex \
with offsets","tool":"od","expect":{"before":{"$before":0},"check":{"$check":0}}},\
{"input":{"length":{"$value":1},"offset":{"$value":2},"paths":["data"]},"name":"slices the dump",\
"tool":"od","expect":{"before":{"$before":1},"stdoutContains":"656c"}},{"input":{},"name":"filters \
printable runs","tool":"strings","expect":{"stdin":"abc\\u0000hello world\\u0000xy","stdoutEquals":"hello \
world\\n"}},{"input":{"minLength":{"$value":1}},"name":"honors the minimum run length","tool":"strings",\
"expect":{"stdin":"abc\\u0000hello\\u0000","stdoutEquals":"abc\\nhello\\n"}}]}
`;
const seedData = writeHook({ data: 'hello\n' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedData, mv('magic2'))];
const Q1C: readonly CheckHook[] = [
  (result): void => {
    expect(result.result.stdout.toString()).toMatch(/00000000: 6865 6c6c\s+hell/u);
    expect(result.result.stdout.toString()).toContain('00000004: 6f0a');
  },
];
const Q1V: readonly unknown[] = [...[mv('magic4'), mv('magic2')], ...[mv('magic1')]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
