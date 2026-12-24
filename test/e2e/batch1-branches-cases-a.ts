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
  W3siaW5wdXQiOnt9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNvcmRzOiB0YWMg
  cmVhZHMgZW1wdHkgc3RkaW4iLCJ0b29sIjoidGFjIiwiZXhwZWN0Ijp7InN0ZGluIjoiIiwic3Rkb3V0RXF1YWxzIjoiIn19LHsi
  aW5wdXQiOnt9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNvcmRzOiBzaHVmIHJl
  YWRzIGVtcHR5IHN0ZGluIiwidG9vbCI6InNodWYiLCJleHBlY3QiOnsic3RkaW4iOiIiLCJzdGRvdXRFcXVhbHMiOiIifX0seyJp
  bnB1dCI6eyJzZXJpYWwiOnRydWV9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNv
  cmRzOiBwYXN0ZSBzZXJpYWwgcmVhZHMgZW1wdHkgc3RkaW4iLCJ0b29sIjoicGFzdGUiLCJleHBlY3QiOnsic3RkaW4iOiIiLCJz
  dGRvdXRFcXVhbHMiOiIifX0seyJpbnB1dCI6e30sIm5hbWUiOiJoYW5kbGVzIGVtcHR5IGlucHV0cyBhbmQgbWlzc2luZy1uZXds
  aW5lIHJlY29yZHM6IG5sIG51bWJlcnMgYSBsYXN0IGxpbmUgd2l0aG91dCBhIG5ld2xpbmUiLCJ0b29sIjoibmwiLCJleHBlY3Qi
  Onsic3RkaW4iOiJhIiwic3Rkb3V0RXF1YWxzIjoiICAgICAxXHRhIn19LHsiaW5wdXQiOnsibWluTGVuZ3RoIjp7IiR2YWx1ZSI6
  MH19LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNvcmRzOiBzdHJpbmdzIGRyb3Bz
  IHJ1bnMgYmVsb3cgdGhlIG1pbmltdW0gbGVuZ3RoIiwidG9vbCI6InN0cmluZ3MiLCJleHBlY3QiOnsic3RkaW4iOiJzaG9ydCIs
  InN0ZG91dEVxdWFscyI6IiJ9fSx7ImlucHV0Ijp7fSwibmFtZSI6ImhhbmRsZXMgZW1wdHkgaW5wdXRzIGFuZCBtaXNzaW5nLW5l
  d2xpbmUgcmVjb3JkczogZm9sZCB3cmFwcyBhIGxvbmcgbGluZSIsInRvb2wiOiJmb2xkIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRj
  aGVjayI6MH0sInN0ZGluIjp7IiR2YWx1ZSI6MX19fSx7ImlucHV0Ijp7InNwYWNlcyI6dHJ1ZSwid2lkdGgiOnsiJHZhbHVlIjoy
  fX0sIm5hbWUiOiJoYW5kbGVzIGVtcHR5IGlucHV0cyBhbmQgbWlzc2luZy1uZXdsaW5lIHJlY29yZHM6IGZvbGQgYnJlYWtzIGF0
  IHNwYWNlcyIsInRvb2wiOiJmb2xkIiwiZXhwZWN0Ijp7InN0ZGluIjoiYWJjZGVmZ2ggaWpcbiIsInN0ZG91dEVxdWFscyI6ImFi
  Y1xuZGVmXG5naCBcbmlqXG4ifX0seyJpbnB1dCI6eyJieXRlcyI6eyIkdmFsdWUiOjN9LCJpbnB1dCI6ImVtcHR5IiwicHJlZml4
  IjoiYiJ9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNvcmRzOiBzcGxpdCBhbiBl
  bXB0eSBmaWxlIGJ5IGJ5dGVzIiwidG9vbCI6InNwbGl0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwibWV0YWRh
  dGEiOnsiY2h1bmtzIjp7IiR2YWx1ZSI6NH19fX0seyJpbnB1dCI6eyJpbnB1dCI6ImVtcHR5IiwibGluZXMiOnsiJHZhbHVlIjo1
  fSwicHJlZml4IjoibCJ9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSByZWNvcmRzOiBz
  cGxpdCBhbiBlbXB0eSBmaWxlIGJ5IGxpbmVzIiwidG9vbCI6InNwbGl0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjox
  fSwibWV0YWRhdGEiOnsiY2h1bmtzIjp7IiR2YWx1ZSI6NH19fX0seyJpbnB1dCI6eyJpbnB1dCI6Im5vZW9sIiwibGluZXMiOnsi
  JHZhbHVlIjo0fSwicHJlZml4IjoibiJ9LCJuYW1lIjoiaGFuZGxlcyBlbXB0eSBpbnB1dHMgYW5kIG1pc3NpbmctbmV3bGluZSBy
  ZWNvcmRzOiBzcGxpdCBhIGZpbGUgd2l0aG91dCBhIGZpbmFsIG5ld2xpbmUiLCJ0b29sIjoic3BsaXQiLCJleHBlY3QiOnsiYmVm
  b3JlIjp7IiRiZWZvcmUiOjJ9LCJtZXRhZGF0YSI6eyJjaHVua3MiOnsiJHZhbHVlIjo1fX19fSx7ImlucHV0Ijp7ImJsb2NrU2l6
  ZSI6eyIkdmFsdWUiOjV9LCJjb3VudCI6eyIkdmFsdWUiOjR9LCJpbnB1dCI6ImRhdGEifSwibmFtZSI6ImNvdmVycyBkZCBsaW1p
  dHMgYW5kIGNvbW0gcmVhZCBmYWlsdXJlczogZGQgbGltaXRzIHRoZSBjb3B5IGNvdW50IiwidG9vbCI6ImRkIiwiZXhwZWN0Ijp7
  ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwibWV0YWRhdGEiOnsiYnl0ZXMiOnsiJHZhbHVlIjo1fX19fSx7ImlucHV0Ijp7ImJsb2Nr
  U2l6ZSI6eyIkdmFsdWUiOjN9LCJpbnB1dCI6ImRhdGEiLCJvdXRwdXQiOiJlbXB0eS1vdXQiLCJza2lwIjp7IiR2YWx1ZSI6Nn19
  LCJuYW1lIjoiY292ZXJzIGRkIGxpbWl0cyBhbmQgY29tbSByZWFkIGZhaWx1cmVzOiBkZCBza2lwcyBwYXN0IHRoZSBlbmQiLCJ0
  b29sIjoiZGQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJtZXRhZGF0YSI6eyJieXRlcyI6eyIkdmFsdWUiOjd9
  fX19LHsiaW5wdXQiOnsibGVmdCI6ImRpciIsInJpZ2h0IjoiZGF0YSJ9LCJuYW1lIjoiY292ZXJzIGRkIGxpbWl0cyBhbmQgY29t
  bSByZWFkIGZhaWx1cmVzOiBjb21tIHJlamVjdHMgYSBkaXJlY3RvcnkgaW5wdXQiLCJ0b29sIjoiY29tbSIsImV4cGVjdCI6eyJi
  ZWZvcmUiOnsiJGJlZm9yZSI6NX0sImVycm9yIjoibm90LWZpbGUifX1d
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
