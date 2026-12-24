import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arHeader,
  cpioEntry,
  expectUptime,
  FAKE_DATE,
  seed,
  seedArchive,
} from './batch1-branches-support.js';
import {
  type BeforeHook,
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  namedKey146,
  namedKey163,
  namedKey76,
} from '../named-keys.js';
import { cpioRun } from './batch1-archive-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { localIso } from '../../src/tools/date.js';
import { mv } from '../magic-numbers.js';

/** CASES_B branch cases. */
const Q1: string = `
  W3siaW5wdXQiOnsibGVmdCI6ImVtcHR5MSIsInJpZ2h0IjoiZW1wdHkyIn0sIm5hbWUiOiJjb3ZlcnMgZGQgbGltaXRzIGFuZCBj
  b21tIHJlYWQgZmFpbHVyZXM6IGNvbW0gY29tcGFyZXMgZW1wdHkgZmlsZXMiLCJ0b29sIjoiY29tbSIsImV4cGVjdCI6eyJiZWZv
  cmUiOnsiJGJlZm9yZSI6MH0sInN0ZG91dEVxdWFscyI6IiJ9fSx7ImlucHV0Ijp7fSwibmFtZSI6ImNvdmVycyBkYXRlIGRlZmF1
  bHRzLCBmaW5kbW50IGhlYWRlcnMgYW5kIHVwdGltZSBkdXJhdGlvbnM6IGRhdGUgZGVmYXVsdHMgdG8gSVNPIG91dHB1dCIsInRv
  b2wiOiJkYXRlIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MH0sInN0ZG91dE1hdGNoZXMiOnsiJHJlZ2V4cCI6WyJeXFxk
  ezR9LVxcZHsyfS1cXGR7Mn1UIiwidSJdfX19LHsiaW5wdXQiOnt9LCJuYW1lIjoiY292ZXJzIGRhdGUgZGVmYXVsdHMsIGZpbmRt
  bnQgaGVhZGVycyBhbmQgdXB0aW1lIGR1cmF0aW9uczogZmluZG1udCBwcmludHMgdGhlIGRlZmF1bHQgaGVhZGVyIiwidG9vbCI6
  ImZpbmRtbnQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjoxfSwic3Rkb3V0Q29udGFpbnMiOiJUQVJHRVQgU09VUkNFIEZT
  VFlQRSBPUFRJT05TIn19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6ImJsYW5rLmEiLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoic2tpcHMg
  c3ltYm9sIHRhYmxlcyBhbmQgZGVmYXVsdHMgYmxhbmsgYXIgZmllbGRzOiBhciBsaXN0cyBhIGJsYW5rIG1lbWJlciBoZWFkZXIi
  LCJ0b29sIjoiYXIiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRFcXVhbHMiOiJiLnR4dFxuIn19LHsi
  aW5wdXQiOnsiYXJjaGl2ZSI6ImJsYW5rLmEiLCJtb2RlIjoiZXh0cmFjdCJ9LCJuYW1lIjoic2tpcHMgc3ltYm9sIHRhYmxlcyBh
  bmQgZGVmYXVsdHMgYmxhbmsgYXIgZmllbGRzOiBhciBleHRyYWN0cyBhIGJsYW5rIG1lbWJlciBoZWFkZXIiLCJ0b29sIjoiYXIi
  LCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjJ9LCJtZXRhZGF0YSI6eyJleHRyYWN0ZWQiOnsiJHZhbHVlIjowfX19fSx7
  ImlucHV0Ijp7ImFyY2hpdmUiOiJ0cnVuYy5hIiwibW9kZSI6Imxpc3QifSwibmFtZSI6InJlamVjdHMgdHJ1bmNhdGVkIGFuZCB1
  bnNhZmUgYXIgYXJjaGl2ZXM6IGFyIHJlamVjdHMgYSB0cnVuY2F0ZWQgbWVtYmVyIiwidG9vbCI6ImFyIiwiZXhwZWN0Ijp7ImJl
  Zm9yZSI6eyIkYmVmb3JlIjozfSwiZXJyb3IiOiJhcmNoaXZlIn19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6ImV2aWwuYSIsIm1vZGUi
  OiJleHRyYWN0In0sIm5hbWUiOiJyZWplY3RzIHRydW5jYXRlZCBhbmQgdW5zYWZlIGFyIGFyY2hpdmVzOiBhciByZWplY3RzIGEg
  dHJhdmVyc2FsIG1lbWJlciIsInRvb2wiOiJhciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sImVycm9yIjoiYXJj
  aGl2ZSJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJzaG9ydC5jcGlvIiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImhhbmRsZXMgY3Bp
  byB0cnVuY2F0aW9uLCBiYWQgbWFnaWMgYW5kIHVuc2FmZSBtZW1iZXJzOiBjcGlvIHJlamVjdHMgYSB0cnVuY2F0ZWQgaGVhZGVy
  IiwidG9vbCI6ImNwaW8iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJlcnJvciI6ImFyY2hpdmUifX0seyJpbnB1
  dCI6eyJhcmNoaXZlIjoiYmFkLmNwaW8iLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoiaGFuZGxlcyBjcGlvIHRydW5jYXRpb24sIGJh
  ZCBtYWdpYyBhbmQgdW5zYWZlIG1lbWJlcnM6IGNwaW8gcmVqZWN0cyBiYWQgbWFnaWMiLCJ0b29sIjoiY3BpbyIsImV4cGVjdCI6
  eyJiZWZvcmUiOnsiJGJlZm9yZSI6Nn0sImVycm9yIjoiYXJjaGl2ZSJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJldmlsLmNwaW8i
  LCJkaXJlY3RvcnkiOiJvdXQiLCJtb2RlIjoiZXh0cmFjdCJ9LCJuYW1lIjoiaGFuZGxlcyBjcGlvIHRydW5jYXRpb24sIGJhZCBt
  YWdpYyBhbmQgdW5zYWZlIG1lbWJlcnM6IGNwaW8gcmVqZWN0cyBhIHRyYXZlcnNhbCBtZW1iZXIiLCJ0b29sIjoiY3BpbyIsImV4
  cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6N30sImVycm9yIjoiYXJjaGl2ZSJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJzdGRp
  bi5jcGlvIiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImhhbmRsZXMgY3BpbyB0cnVuY2F0aW9uLCBiYWQgbWFnaWMgYW5kIHVuc2Fm
  ZSBtZW1iZXJzOiBjcGlvIGxpc3RzIGEgbWVtYmVyIGNyZWF0ZWQgZnJvbSBzdGRpbiIsInRvb2wiOiJjcGlvIiwiZXhwZWN0Ijp7
  ImJlZm9yZSI6eyIkYmVmb3JlIjo4fSwic3Rkb3V0RXF1YWxzIjoic3RkaW5cbiJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJwbGFp
  bi5jcGlvIiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImhhbmRsZXMgY3BpbyB0cnVuY2F0aW9uLCBiYWQgbWFnaWMgYW5kIHVuc2Fm
  ZSBtZW1iZXJzOiBjcGlvIGxpc3RzIGEgbWVtYmVyIGNyZWF0ZWQgZnJvbSBwYXRocyIsInRvb2wiOiJjcGlvIiwiZXhwZWN0Ijp7
  ImJlZm9yZSI6eyIkYmVmb3JlIjo5fSwic3Rkb3V0RXF1YWxzIjoiZmlsZVxuIn19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6InBsYWlu
  LmNwaW8iLCJtb2RlIjoiZXh0cmFjdCJ9LCJuYW1lIjoiaGFuZGxlcyBjcGlvIHRydW5jYXRpb24sIGJhZCBtYWdpYyBhbmQgdW5z
  YWZlIG1lbWJlcnM6IGNwaW8gZXh0cmFjdHMgYSBwbGFpbiBtZW1iZXIiLCJ0b29sIjoiY3BpbyIsImV4cGVjdCI6eyJiZWZvcmUi
  OnsiJGJlZm9yZSI6MTB9LCJtZXRhZGF0YSI6eyJleHRyYWN0ZWQiOnsiJHZhbHVlIjowfX19fV0=
`;
const blankHeader = arHeader(
  'b.txt',
  mv('magic0'),
  { ...{ gid: '', mode: '' }, ...{ mtime: '', uid: '' } },
);
const blankArchive = seedArchive('blank.a', [
  '!<arch>\n',
  arHeader('/', mv('magic0')),
  blankHeader,
]);
const seedStdinCpio = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const request: Record<string, unknown> = { ...{ archive: 'stdin.cpio', input: 'x' }, mode: 'create' };
  await cpioRun(sb, request);
};
const seedPlainCpio = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'file'), 'x');
  const request: Record<string, unknown> = { ...{ archive: 'plain.cpio', mode: 'create' }, paths: ['file'] };
  await cpioRun(sb, request);
};
const Q1B: readonly BeforeHook[] = [
  seed({ empty1: '', empty2: '' }),
  blankArchive,
  blankArchive,
  seed({ [namedKey163]: `!<arch>\n${arHeader('a', mv('magic99'))}` }),
  seedArchive('evil.a', ['!<arch>\n', arHeader('../evil', mv('magic0'))]),
  seed({ [namedKey146]: '070701' }),
  seed({ [namedKey76]: Buffer.alloc(mv('magic110'), mv('magic0x20')) }),
  seedArchive('evil.cpio', [cpioEntry('../evil'), cpioEntry('TRAILER!!!')]),
  seedStdinCpio,
  seedPlainCpio,
  seedPlainCpio,
];
const Q1C: readonly CheckHook[] = [
  (): void => {
    expect(localIso(FAKE_DATE)).toBe('2020-01-02T03:04:05-02:00');
  },
  expectUptime,
];
const Q1V: readonly unknown[] = [mv('magic1')];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_B: readonly ToolCase[] = decodeJsonCases(Q1, Q1H);
