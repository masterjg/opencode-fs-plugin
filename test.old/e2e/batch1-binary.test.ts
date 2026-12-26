import type { BeforeHook, CheckHook } from '../case-builder.js';
import { defineBatchSuite, rootHook } from './batch1-suite.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  FORMATS,
  seedFormats,
  setup,
} from './batch1-binary-support.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { expect } from 'vitest';
import { NUMBER_255 } from '../numbers.js';

const Q1: unknown = fixtureSuite('binary tool cases', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: { paths: hookValue(ZERO) },
    name: 'detects common formats and text',
    tool: 'file',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: 'png: image/png\n' }),
    input: { mime: true, paths: ['png'] },
    name: 'prints MIME types',
    tool: 'file',
  },
  {
    expect: 'not-found',
    input: { paths: ['missing'] },
    name: 'rejects a missing path',
    tool: 'file',
  },
  {
    expect: 'not-file',
    input: { paths: ['.'] },
    name: 'rejects a directory',
    tool: 'file',
  },
  {
    expect: { stdin: 'hello', stdoutEquals: 'aGVsbG8=\n' },
    input: { wrap: hookValue(ONE) },
    name: 'encodes without wrapping',
    tool: 'base64',
  },
  {
    expect: { stdin: 'hello', stdoutEquals: 'aGVs\nbG8=\n' },
    input: { wrap: hookValue(TWO) },
    name: 'wraps encoded output',
    tool: 'base64',
  },
  {
    expect: { stdin: 'aGVsbG8=\n', stdoutEquals: 'hello' },
    input: { decode: true },
    name: 'decodes',
    tool: 'base64',
  },
  {
    expect: { stdin: 'aG Vs!bG8=', stdoutEquals: 'hello' },
    input: { decode: true, ignoreGarbage: true },
    name: 'ignores garbage while decoding',
    tool: 'base64',
  },
  {
    expect: stateExpect({ check: ONE, stdin: hookValue(THREE) }),
    input: { decode: true },
    name: 'decodes binary',
    tool: 'base64',
  },
  {
    expect: { error: 'invalid', stdin: '!!!!' },
    input: { decode: true },
    name: 'rejects non-base64 characters',
    tool: 'base64',
  },
  {
    expect: { error: 'invalid', stdin: 'a' },
    input: { decode: true },
    name: 'rejects a truncated length',
    tool: 'base64',
  },
]);
const seed = rootHook(seedFormats);
const Q1B: readonly BeforeHook[] = [seed, seed];
const Q1C: readonly CheckHook[] = [
  (result): void => {
    const out: string = result.result.stdout.toString();
    expect(out).toContain('empty: empty');
    expect(out.split('\n')).toContain('ascii: ASCII text');
    expect(out).toMatch(/utf8: UTF-8 Unicode text/u);
    expect(out).toContain('png: PNG image data');
    expect(out.split('\n')).toContain('elf: ELF executable');
    expect(out).toMatch(/gzip: gzip compressed data/u);
    expect(out).toContain('data: data');
    expect(out.split('\n')).toContain('invalid: data');
    expect(out).toMatch(/tar: POSIX tar archive/u);
  },
  (result): void => {
    expect([...result.result.stdout]).toEqual([...[ZERO, ONE], NUMBER_255]);
  },
];
const Q1V: readonly unknown[] = [
  FORMATS,
  ZERO,
  FOUR,
  Buffer.from([...[ZERO, ONE], NUMBER_255]).toString('base64'),
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
