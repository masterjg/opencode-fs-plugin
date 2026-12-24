import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import {
  defineBatchSuite,
  repeatHooks,
  sandboxSetup,
  writeHook,
} from './batch1-suite.js';
import {
  EIGHT,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { expect } from 'vitest';

const setup = sandboxSetup('fs-batch1-owner-dd-');

const Q1: unknown = fixtureSuite('owner and dd cases', [
  {
    expect: stateExpect({
      before: ZERO,
      file: { content: '01234567', path: 'out' },
      metadata: { bytes: hookValue(TWO), records: hookValue(ONE) },
    }),
    input: {
      blockSize: hookValue(ZERO),
      count: hookValue(ONE),
      input: 'in',
      output: 'out',
    },
    name: 'copies blocks with count',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: ONE, file: { content: '4567', path: 'skip' } }),
    input: {
      blockSize: hookValue(ZERO),
      count: hookValue(THREE),
      input: 'in',
      output: 'skip',
      skip: hookValue(THREE),
    },
    name: 'copies blocks with skip',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: TWO, check: ZERO }),
    input: {
      blockSize: hookValue(ONE),
      count: hookValue(THREE),
      input: 'in',
      output: 'seek',
      seek: hookValue(THREE),
    },
    name: 'seeks over the output',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: THREE, stdoutContains: 'bytes copied' }),
    input: {
      blockSize: hookValue(ZERO),
      count: hookValue(THREE),
      input: 'in',
      status: true,
    },
    name: 'prints block status',
    tool: 'dd',
  },
  {
    expect: { stdin: 'abcdef', stdoutEquals: 'abcdef' },
    input: { blockSize: hookValue(ONE) },
    name: 'copies stdin to stdout',
    tool: 'dd',
  },
  {
    expect: 'invalid',
    input: { },
    name: 'rejects a missing block size',
    tool: 'dd',
  },
]);
const seedIn = writeHook({ in: '0123456789' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedIn, FOUR)];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    const seek: Buffer = await fs.readFile(path.join(root, 'seek'));
    expect(seek.subarray(ZERO, TWO)).toEqual(Buffer.alloc(TWO));
  },
];
const Q1V: readonly unknown[] = [...[FOUR, TWO], ...[EIGHT, ONE]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
