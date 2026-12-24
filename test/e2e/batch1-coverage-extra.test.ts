import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const Q1: string = `
  eyJ0aXRsZSI6Im9wdGlvbiBhbmQgZXJyb3IgYnJhbmNoZXMiLCJjYXNlcyI6W3siaW5wdXQiOnsiZm9ybWF0IjoiZGF0ZSIsInV0
  YyI6dHJ1ZSwidmFsdWUiOiJAMCJ9LCJuYW1lIjoiY292ZXJzIGRhdGUgc3R5bGVzLCBwcyBtaXNzZXMgYW5kIGNob3duIG5vbi1k
  aXJlY3RvcmllczogdXRjIGRhdGUiLCJ0b29sIjoiZGF0ZSIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6IjE5NzAifX0seyJp
  bnB1dCI6eyJmb3JtYXQiOiJkYXRlIiwidmFsdWUiOiJAMCJ9LCJuYW1lIjoiY292ZXJzIGRhdGUgc3R5bGVzLCBwcyBtaXNzZXMg
  YW5kIGNob3duIG5vbi1kaXJlY3RvcmllczogbG9jYWwgZGF0ZSIsInRvb2wiOiJkYXRlIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRj
  aGVjayI6MH19fSx7ImlucHV0Ijp7ImNvbW1hbmQiOiJkZWZpbml0ZWx5LW5vdC1ydW5uaW5nLXh5eiJ9LCJuYW1lIjoiY292ZXJz
  IGRhdGUgc3R5bGVzLCBwcyBtaXNzZXMgYW5kIGNob3duIG5vbi1kaXJlY3RvcmllczogcHMgbWlzcyIsInRvb2wiOiJwcyIsImV4
  cGVjdCI6eyJtZXRhZGF0YSI6eyJwcm9jZXNzZXMiOnsiJHZhbHVlIjowfX19fSx7ImlucHV0Ijp7InBhdGhzIjpbImZpbGUiXSwi
  cmVjdXJzaXZlIjp0cnVlLCJ1aWQiOnsiJHZhbHVlIjoxfX0sIm5hbWUiOiJjb3ZlcnMgZGF0ZSBzdHlsZXMsIHBzIG1pc3NlcyBh
  bmQgY2hvd24gbm9uLWRpcmVjdG9yaWVzOiBjaG93biByZWN1cnNpdmUiLCJ0b29sIjoiY2hvd24iLCJleHBlY3QiOnsiYmVmb3Jl
  Ijp7IiRiZWZvcmUiOjB9LCJtZXRhZGF0YSI6eyJjaGFuZ2VkIjp7IiR2YWx1ZSI6Mn19fX0seyJpbnB1dCI6eyJwYXRocyI6WyIv
  Il0sInF1aWV0Ijp0cnVlfSwibmFtZSI6ImNvdmVycyBtb3VudCwgc3BsaXQgYW5kIGRkIGVkZ2UgcGF0aHM6IG1vdW50cG9pbnQi
  LCJ0b29sIjoibW91bnRwb2ludCIsImV4cGVjdCI6eyJleGl0Q29kZSI6eyIkdmFsdWUiOjB9fX0seyJpbnB1dCI6eyJub0hlYWRl
  ciI6dHJ1ZSwicGF0aHMiOlsiL3RtcCJdfSwibmFtZSI6ImNvdmVycyBtb3VudCwgc3BsaXQgYW5kIGRkIGVkZ2UgcGF0aHM6IGZp
  bmRtbnQiLCJ0b29sIjoiZmluZG1udCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjF9fX0seyJpbnB1dCI6eyJpbnB1dCI6
  ImRhdGEiLCJsaW5lcyI6eyIkdmFsdWUiOjJ9fSwibmFtZSI6ImNvdmVycyBtb3VudCwgc3BsaXQgYW5kIGRkIGVkZ2UgcGF0aHM6
  IHNwbGl0IGRlZmF1bHQgcHJlZml4IiwidG9vbCI6InNwbGl0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoxfSwibWV0
  YWRhdGEiOnsiZmlsZXMiOlsieGFhIiwieGFiIl19fX0seyJpbnB1dCI6eyJsaW5lcyI6eyIkdmFsdWUiOjJ9LCJwcmVmaXgiOiJw
  In0sIm5hbWUiOiJjb3ZlcnMgbW91bnQsIHNwbGl0IGFuZCBkZCBlZGdlIHBhdGhzOiBzcGxpdCBzdGRpbiIsInRvb2wiOiJzcGxp
  dCIsImV4cGVjdCI6eyJtZXRhZGF0YSI6eyJjaHVua3MiOnsiJHZhbHVlIjozfX0sInN0ZGluIjoiMVxuMlxuIn19LHsiaW5wdXQi
  OnsiYmxvY2tTaXplIjp7IiR2YWx1ZSI6M30sImNvdW50Ijp7IiR2YWx1ZSI6Mn0sImlucHV0IjoiZGF0YSIsInNlZWsiOnsiJHZh
  bHVlIjoyfX0sIm5hbWUiOiJjb3ZlcnMgbW91bnQsIHNwbGl0IGFuZCBkZCBlZGdlIHBhdGhzOiBkZCBzZWVrIiwidG9vbCI6ImRk
  IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2siOnsiJGNoZWNrIjoyfX19LHsiaW5wdXQiOnsiYmxvY2tT
  aXplIjp7IiR2YWx1ZSI6NH0sImlucHV0IjoiZGF0YSIsInNraXAiOnsiJHZhbHVlIjo1fX0sIm5hbWUiOiJjb3ZlcnMgbW91bnQs
  IHNwbGl0IGFuZCBkZCBlZGdlIHBhdGhzOiBkZCBwYXN0IGVuZCIsInRvb2wiOiJkZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6M30sIm1ldGFkYXRhIjp7ImJ5dGVzIjp7IiR2YWx1ZSI6MH19fX0seyJpbnB1dCI6eyJpbnB1dCI6Im1pc3NpbmcifSwi
  bmFtZSI6ImNvdmVycyBtb3VudCwgc3BsaXQgYW5kIGRkIGVkZ2UgcGF0aHM6IGRkIG1pc3NpbmcgaW5wdXQiLCJ0b29sIjoiZGQi
  LCJleHBlY3QiOiJub3QtZm91bmQifSx7ImlucHV0Ijp7fSwibmFtZSI6ImNvdmVycyBkZWZhdWx0IHN5bmMgYW5kIHZlcmJvc2Ug
  Y3BpbyBleHRyYWN0aW9uOiBzeW5jIiwidG9vbCI6InN5bmMiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJtZXRh
  ZGF0YSI6eyJzeW5jZWQiOnsiJHZhbHVlIjoyfX19fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJhLmNwaW8iLCJkaXJlY3RvcnkiOiJv
  dXQiLCJtb2RlIjoiZXh0cmFjdCIsInZlcmJvc2UiOnRydWV9LCJuYW1lIjoiY292ZXJzIGRlZmF1bHQgc3luYyBhbmQgdmVyYm9z
  ZSBjcGlvIGV4dHJhY3Rpb246IGNwaW8gdmVyYm9zZSBleHRyYWN0IiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOnsiYmVmb3JlIjp7
  IiRiZWZvcmUiOjV9LCJzdGRvdXRFcXVhbHMiOiJtXG4ifX1dfQ==
`;
const seedData = FIXTURES.one('data', 'a\nb\n');
const Q1B: readonly BeforeHook[] = [
  FIXTURES.one('file', 'x'),
  ...repeatHooks(seedData, mv('magic3')),
  FIXTURES.one('seed', 'x'),
  FIXTURES.archive,
];
const Q1C: readonly CheckHook[] = [
  (result): void => expect(result.result.stdout.toString().length).toBeGreaterThan(mv('magic0')),
  (result): void => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(mv('magic0')),
  (result): void => {
    expect(result.result.stdout.subarray(mv('magic0'), mv('magic2'))).toEqual(Buffer.alloc(mv('magic2')));
  },
];
const UID: number = process.getuid?.() ?? mv('magic0');
const Q1V: readonly unknown[] = [
  ...[...[mv('magic0'), UID], ...[mv('magic1'), mv('magic2')]],
  ...[mv('magic4'), mv('magic10')],
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
