import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  defineBatchSuite,
  repeatHooks,
  sandboxSetup,
  writeHook,
} from './batch1-suite.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const setup = sandboxSetup('fs-batch1-owner-dd-');

const Q1: string = `
{"title":"owner and dd cases","cases":[{"input":{"blockSize":{"$value":0},"count":{"$value":1},\
"input":"in","output":"out"},"name":"copies blocks with count","tool":"dd",\
"expect":{"before":{"$before":0},"file":{"content":"01234567","path":"out"},\
"metadata":{"bytes":{"$value":2},"records":{"$value":1}}}},{"input":{"blockSize":{"$value":0},\
"count":{"$value":3},"input":"in","output":"skip","skip":{"$value":3}},"name":"copies blocks with skip",\
"tool":"dd","expect":{"before":{"$before":1},"file":{"content":"4567","path":"skip"}}},\
{"input":{"blockSize":{"$value":1},"count":{"$value":3},"input":"in","output":"seek","seek":{"$value":3}},\
"name":"seeks over the output","tool":"dd","expect":{"before":{"$before":2},"check":{"$check":0}}},\
{"input":{"blockSize":{"$value":0},"count":{"$value":3},"input":"in","status":true},"name":"prints block \
status","tool":"dd","expect":{"before":{"$before":3},"stdoutContains":"bytes copied"}},\
{"input":{"blockSize":{"$value":1}},"name":"copies stdin to stdout","tool":"dd",\
"expect":{"stdin":"abcdef","stdoutEquals":"abcdef"}},{"input":{},"name":"rejects a missing block size",\
"tool":"dd","expect":"invalid"}]}
`;
const seedIn = writeHook({ in: '0123456789' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedIn, mv('magic4'))];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    const seek: Buffer = await fs.readFile(path.join(root, 'seek'));
    expect(seek.subarray(mv('magic0'), mv('magic2'))).toEqual(Buffer.alloc(mv('magic2')));
  },
];
const Q1V: readonly unknown[] = [...[mv('magic4'), mv('magic2')], ...[mv('magic8'), mv('magic1')]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
