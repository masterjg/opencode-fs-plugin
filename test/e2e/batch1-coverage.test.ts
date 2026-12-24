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
  eyJ0aXRsZSI6InBhdGggaW5wdXRzIGZvciBmaWx0ZXJzIiwiY2FzZXMiOlt7ImlucHV0Ijp7InBhdGhzIjpbImEiXX0sIm5hbWUi
  OiJyZWFkcyBmaWxlcyBmb3IgdGFjLCByZXYsIG5sLCBmb2xkLCBzaHVmIGFuZCBzdHJpbmdzOiB0YWMiLCJ0b29sIjoidGFjIiwi
  ZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwic3Rkb3V0RXF1YWxzIjoiYmJcbmFhXG4ifX0seyJpbnB1dCI6eyJwYXRo
  cyI6WyJhIl19LCJuYW1lIjoicmVhZHMgZmlsZXMgZm9yIHRhYywgcmV2LCBubCwgZm9sZCwgc2h1ZiBhbmQgc3RyaW5nczogcmV2
  IiwidG9vbCI6InJldiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sInN0ZG91dEVxdWFscyI6ImFhXG5iYlxuIn19
  LHsiaW5wdXQiOnsicGF0aHMiOlsiYSJdLCJ3aWR0aCI6eyIkdmFsdWUiOjB9fSwibmFtZSI6InJlYWRzIGZpbGVzIGZvciB0YWMs
  IHJldiwgbmwsIGZvbGQsIHNodWYgYW5kIHN0cmluZ3M6IG5sIiwidG9vbCI6Im5sIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVm
  b3JlIjoyfSwic3Rkb3V0Q29udGFpbnMiOiIgMVx0YWEifX0seyJpbnB1dCI6eyJwYXRocyI6WyJhIl0sIndpZHRoIjp7IiR2YWx1
  ZSI6MX19LCJuYW1lIjoicmVhZHMgZmlsZXMgZm9yIHRhYywgcmV2LCBubCwgZm9sZCwgc2h1ZiBhbmQgc3RyaW5nczogZm9sZCIs
  InRvb2wiOiJmb2xkIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwic3Rkb3V0RXF1YWxzIjoiYVxuYVxuYlxuYlxu
  In19LHsiaW5wdXQiOnsicGF0aHMiOlsiYSJdfSwibmFtZSI6InJlYWRzIGZpbGVzIGZvciB0YWMsIHJldiwgbmwsIGZvbGQsIHNo
  dWYgYW5kIHN0cmluZ3M6IHNodWYiLCJ0b29sIjoic2h1ZiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sImNoZWNr
  Ijp7IiRjaGVjayI6MH19fSx7ImlucHV0Ijp7InBhdGhzIjpbImJpbiJdfSwibmFtZSI6InJlYWRzIGZpbGVzIGZvciB0YWMsIHJl
  diwgbmwsIGZvbGQsIHNodWYgYW5kIHN0cmluZ3M6IHN0cmluZ3MiLCJ0b29sIjoic3RyaW5ncyIsImV4cGVjdCI6eyJiZWZvcmUi
  OnsiJGJlZm9yZSI6NX0sInN0ZG91dEVxdWFscyI6ImhlbGxvXG53b3JsZFxuIn19LHsiaW5wdXQiOnsicGF0aHMiOlsibG9uZyJd
  fSwibmFtZSI6ImVuY29kZXMgYW5kIGRlY29kZXMgYmFzZTY0IGZpbGVzIHdpdGggdGhlIGRlZmF1bHQgd3JhcDogZW5jb2RlIiwi
  dG9vbCI6ImJhc2U2NCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Nn0sImNoZWNrIjp7IiRjaGVjayI6MX19fSx7Imlu
  cHV0Ijp7ImRlY29kZSI6dHJ1ZSwicGF0aHMiOlsiYjY0Il19LCJuYW1lIjoiZW5jb2RlcyBhbmQgZGVjb2RlcyBiYXNlNjQgZmls
  ZXMgd2l0aCB0aGUgZGVmYXVsdCB3cmFwOiBkZWNvZGUiLCJ0b29sIjoiYmFzZTY0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVm
  b3JlIjo3fSwic3Rkb3V0RXF1YWxzIjoiaGVsbG8ifX0seyJpbnB1dCI6eyJwYXRocyI6WyJlbXB0eSJdfSwibmFtZSI6ImhhbmRs
  ZXMgZW1wdHkgb2Qgb3V0cHV0IGFuZCBkZWZhdWx0IHBhc3RlIGRlbGltaXRlcnM6IG9kIGVtcHR5IiwidG9vbCI6Im9kIiwiZXhw
  ZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo4fSwic3Rkb3V0RXF1YWxzIjoiIn19LHsiaW5wdXQiOnsicGF0aHMiOlsiYSIsImIi
  XX0sIm5hbWUiOiJoYW5kbGVzIGVtcHR5IG9kIG91dHB1dCBhbmQgZGVmYXVsdCBwYXN0ZSBkZWxpbWl0ZXJzOiBwYXN0ZSBjb2x1
  bW5zIiwidG9vbCI6InBhc3RlIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo5fSwic3Rkb3V0RXF1YWxzIjoiYVx0Ylxu
  In19LHsiaW5wdXQiOnsicGF0aHMiOlsiYSIsImIiXSwic2VyaWFsIjp0cnVlfSwibmFtZSI6ImhhbmRsZXMgZW1wdHkgb2Qgb3V0
  cHV0IGFuZCBkZWZhdWx0IHBhc3RlIGRlbGltaXRlcnM6IHBhc3RlIHNlcmlhbCIsInRvb2wiOiJwYXN0ZSIsImV4cGVjdCI6eyJi
  ZWZvcmUiOnsiJGJlZm9yZSI6MTB9LCJzdGRvdXRFcXVhbHMiOiJhXG5iXG4ifX1dfQ==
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
