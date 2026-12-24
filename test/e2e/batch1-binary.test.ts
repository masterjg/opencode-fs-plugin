import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  defineBatchSuite,
  rootHook,
} from './batch1-suite.js';
import {
  FORMATS,
  seedFormats,
  setup,
} from './batch1-binary-support.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const Q1: string = `
{"title":"binary tool cases","cases":[{"input":{"paths":{"$value":0}},"name":"detects common formats and \
text","tool":"file","expect":{"before":{"$before":0},"check":{"$check":0}}},{"input":{"mime":true,\
"paths":["png"]},"name":"prints MIME types","tool":"file","expect":{"before":{"$before":1},\
"stdoutEquals":"png: image/png\\n"}},{"input":{"paths":["missing"]},"name":"rejects a missing path",\
"tool":"file","expect":"not-found"},{"input":{"paths":["."]},"name":"rejects a directory","tool":"file",\
"expect":"not-file"},{"input":{"wrap":{"$value":1}},"name":"encodes without wrapping","tool":"base64",\
"expect":{"stdin":"hello","stdoutEquals":"aGVsbG8=\\n"}},{"input":{"wrap":{"$value":2}},"name":"wraps \
encoded output","tool":"base64","expect":{"stdin":"hello","stdoutEquals":"aGVs\\nbG8=\\n"}},\
{"input":{"decode":true},"name":"decodes","tool":"base64","expect":{"stdin":"aGVsbG8=\\n",\
"stdoutEquals":"hello"}},{"input":{"decode":true,"ignoreGarbage":true},"name":"ignores garbage while \
decoding","tool":"base64","expect":{"stdin":"aG Vs!bG8=","stdoutEquals":"hello"}},\
{"input":{"decode":true},"name":"decodes binary","tool":"base64","expect":{"check":{"$check":1},\
"stdin":{"$value":3}}},{"input":{"decode":true},"name":"rejects non-base64 characters","tool":"base64",\
"expect":{"error":"invalid","stdin":"!!!!"}},{"input":{"decode":true},"name":"rejects a truncated length",\
"tool":"base64","expect":{"error":"invalid","stdin":"a"}}]}
`;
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
    expect([...result.result.stdout]).toEqual([...[mv('magic0'), mv('magic1')], mv('magic255')]);
  },
];
const Q1V: readonly unknown[] = [
  FORMATS,
  mv('magic0'),
  mv('magic4'),
  Buffer.from([...[mv('magic0'), mv('magic1')], mv('magic255')]).toString('base64'),
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
