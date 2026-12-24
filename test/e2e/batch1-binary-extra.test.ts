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
  eyJ0aXRsZSI6ImJpbmFyeSB0b29sIGNhc2VzIiwiY2FzZXMiOlt7ImlucHV0Ijp7InBhdGhzIjpbImRhdGEiXSwid2lkdGgiOnsi
  JHZhbHVlIjowfX0sIm5hbWUiOiJkdW1wcyBoZXggd2l0aCBvZmZzZXRzIiwidG9vbCI6Im9kIiwiZXhwZWN0Ijp7ImJlZm9yZSI6
  eyIkYmVmb3JlIjowfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsibGVuZ3RoIjp7IiR2YWx1ZSI6MX0sIm9mZnNl
  dCI6eyIkdmFsdWUiOjJ9LCJwYXRocyI6WyJkYXRhIl19LCJuYW1lIjoic2xpY2VzIHRoZSBkdW1wIiwidG9vbCI6Im9kIiwiZXhw
  ZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoxfSwic3Rkb3V0Q29udGFpbnMiOiI2NTZjIn19LHsiaW5wdXQiOnt9LCJuYW1lIjoi
  ZmlsdGVycyBwcmludGFibGUgcnVucyIsInRvb2wiOiJzdHJpbmdzIiwiZXhwZWN0Ijp7InN0ZGluIjoiYWJjXHUwMDAwaGVsbG8g
  d29ybGRcdTAwMDB4eSIsInN0ZG91dEVxdWFscyI6ImhlbGxvIHdvcmxkXG4ifX0seyJpbnB1dCI6eyJtaW5MZW5ndGgiOnsiJHZh
  bHVlIjoxfX0sIm5hbWUiOiJob25vcnMgdGhlIG1pbmltdW0gcnVuIGxlbmd0aCIsInRvb2wiOiJzdHJpbmdzIiwiZXhwZWN0Ijp7
  InN0ZGluIjoiYWJjXHUwMDAwaGVsbG9cdTAwMDAiLCJzdGRvdXRFcXVhbHMiOiJhYmNcbmhlbGxvXG4ifX1dfQ==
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
