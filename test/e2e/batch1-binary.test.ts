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
  eyJ0aXRsZSI6ImJpbmFyeSB0b29sIGNhc2VzIiwiY2FzZXMiOlt7ImlucHV0Ijp7InBhdGhzIjp7IiR2YWx1ZSI6MH19LCJuYW1l
  IjoiZGV0ZWN0cyBjb21tb24gZm9ybWF0cyBhbmQgdGV4dCIsInRvb2wiOiJmaWxlIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVm
  b3JlIjowfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsibWltZSI6dHJ1ZSwicGF0aHMiOlsicG5nIl19LCJuYW1l
  IjoicHJpbnRzIE1JTUUgdHlwZXMiLCJ0b29sIjoiZmlsZSIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sInN0ZG91
  dEVxdWFscyI6InBuZzogaW1hZ2UvcG5nXG4ifX0seyJpbnB1dCI6eyJwYXRocyI6WyJtaXNzaW5nIl19LCJuYW1lIjoicmVqZWN0
  cyBhIG1pc3NpbmcgcGF0aCIsInRvb2wiOiJmaWxlIiwiZXhwZWN0Ijoibm90LWZvdW5kIn0seyJpbnB1dCI6eyJwYXRocyI6WyIu
  Il19LCJuYW1lIjoicmVqZWN0cyBhIGRpcmVjdG9yeSIsInRvb2wiOiJmaWxlIiwiZXhwZWN0Ijoibm90LWZpbGUifSx7ImlucHV0
  Ijp7IndyYXAiOnsiJHZhbHVlIjoxfX0sIm5hbWUiOiJlbmNvZGVzIHdpdGhvdXQgd3JhcHBpbmciLCJ0b29sIjoiYmFzZTY0Iiwi
  ZXhwZWN0Ijp7InN0ZGluIjoiaGVsbG8iLCJzdGRvdXRFcXVhbHMiOiJhR1ZzYkc4PVxuIn19LHsiaW5wdXQiOnsid3JhcCI6eyIk
  dmFsdWUiOjJ9fSwibmFtZSI6IndyYXBzIGVuY29kZWQgb3V0cHV0IiwidG9vbCI6ImJhc2U2NCIsImV4cGVjdCI6eyJzdGRpbiI6
  ImhlbGxvIiwic3Rkb3V0RXF1YWxzIjoiYUdWc1xuYkc4PVxuIn19LHsiaW5wdXQiOnsiZGVjb2RlIjp0cnVlfSwibmFtZSI6ImRl
  Y29kZXMiLCJ0b29sIjoiYmFzZTY0IiwiZXhwZWN0Ijp7InN0ZGluIjoiYUdWc2JHOD1cbiIsInN0ZG91dEVxdWFscyI6ImhlbGxv
  In19LHsiaW5wdXQiOnsiZGVjb2RlIjp0cnVlLCJpZ25vcmVHYXJiYWdlIjp0cnVlfSwibmFtZSI6Imlnbm9yZXMgZ2FyYmFnZSB3
  aGlsZSBkZWNvZGluZyIsInRvb2wiOiJiYXNlNjQiLCJleHBlY3QiOnsic3RkaW4iOiJhRyBWcyFiRzg9Iiwic3Rkb3V0RXF1YWxz
  IjoiaGVsbG8ifX0seyJpbnB1dCI6eyJkZWNvZGUiOnRydWV9LCJuYW1lIjoiZGVjb2RlcyBiaW5hcnkiLCJ0b29sIjoiYmFzZTY0
  IiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MX0sInN0ZGluIjp7IiR2YWx1ZSI6M319fSx7ImlucHV0Ijp7ImRlY29kZSI6
  dHJ1ZX0sIm5hbWUiOiJyZWplY3RzIG5vbi1iYXNlNjQgY2hhcmFjdGVycyIsInRvb2wiOiJiYXNlNjQiLCJleHBlY3QiOnsiZXJy
  b3IiOiJpbnZhbGlkIiwic3RkaW4iOiIhISEhIn19LHsiaW5wdXQiOnsiZGVjb2RlIjp0cnVlfSwibmFtZSI6InJlamVjdHMgYSB0
  cnVuY2F0ZWQgbGVuZ3RoIiwidG9vbCI6ImJhc2U2NCIsImV4cGVjdCI6eyJlcnJvciI6ImludmFsaWQiLCJzdGRpbiI6ImEifX1d
  fQ==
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
