import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineBatchSuite,
  fileHook,
  repeatHooks,
  writeHook,
} from './batch1-suite.js';
import { memberArchive, setup } from './batch1-archive-support.js';
import type { BeforeHook } from '../json-cases.js';
import { mv } from '../magic-numbers.js';

const writeLongName = fileHook('this-name-is-way-too-long-for-ar.txt', 'x');

const writePlain = writeHook({ plain: 'not an ar' });

const writeCorrupt = writeHook({ corrupt: `!<arch>\n${'x'.repeat(mv('magic60'))}` });

const Q1: string = `
  eyJ0aXRsZSI6ImFyY2hpdmUgdG9vbHMiLCJjYXNlcyI6W3siaW5wdXQiOnsiYXJjaGl2ZSI6ImxpYi5hIiwibW9kZSI6ImNyZWF0
  ZSIsInBhdGhzIjpbImEudHh0IiwiYi50eHQiXX0sIm5hbWUiOiJhciBjcmVhdGVzLCBsaXN0cyBhbmQgZXh0cmFjdHMgbWVtYmVy
  czogY3JlYXRlIiwidG9vbCI6ImFyIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwibWV0YWRhdGEiOnsibWVtYmVy
  cyI6WyJhLnR4dCIsImIudHh0Il19fX0seyJpbnB1dCI6eyJhcmNoaXZlIjoibGliLmEiLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoi
  YXIgY3JlYXRlcywgbGlzdHMgYW5kIGV4dHJhY3RzIG1lbWJlcnM6IGxpc3QiLCJ0b29sIjoiYXIiLCJleHBlY3QiOnsiYmVmb3Jl
  Ijp7IiRiZWZvcmUiOjF9LCJzdGRvdXRFcXVhbHMiOiJhLnR4dFxuYi50eHRcbiJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJsaWIu
  YSIsImRpcmVjdG9yeSI6Im91dCIsIm1vZGUiOiJleHRyYWN0In0sIm5hbWUiOiJhciBjcmVhdGVzLCBsaXN0cyBhbmQgZXh0cmFj
  dHMgbWVtYmVyczogZXh0cmFjdCIsInRvb2wiOiJhciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Mn0sImZpbGUiOnsi
  Y29udGVudCI6ImFscGhhXG4iLCJwYXRoIjoib3V0L2EudHh0In0sIm1ldGFkYXRhIjp7ImV4dHJhY3RlZCI6eyIkdmFsdWUiOjB9
  fX19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6ImxpYi5hIiwibWVtYmVycyI6WyJiLnR4dCJdLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoi
  YXIgY3JlYXRlcywgbGlzdHMgYW5kIGV4dHJhY3RzIG1lbWJlcnM6IGZpbHRlcmVkIGxpc3QiLCJ0b29sIjoiYXIiLCJleHBlY3Qi
  OnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJzdGRvdXRFcXVhbHMiOiJiLnR4dFxuIn19LHsiaW5wdXQiOnsiYXJjaGl2ZSI6Imxp
  Yi5hIiwiZGlyZWN0b3J5Ijoib25lIiwibWVtYmVycyI6WyJhLnR4dCJdLCJtb2RlIjoiZXh0cmFjdCJ9LCJuYW1lIjoiYXIgY3Jl
  YXRlcywgbGlzdHMgYW5kIGV4dHJhY3RzIG1lbWJlcnM6IGZpbHRlcmVkIGV4dHJhY3QiLCJ0b29sIjoiYXIiLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJtZXRhZGF0YSI6eyJleHRyYWN0ZWQiOnsiJHZhbHVlIjoxfX19fSx7ImlucHV0Ijp7ImFy
  Y2hpdmUiOiJiYWQuYSIsIm1vZGUiOiJjcmVhdGUiLCJwYXRocyI6WyJ0aGlzLW5hbWUtaXMtd2F5LXRvby1sb25nLWZvci1hci50
  eHQiXX0sIm5hbWUiOiJhciByZWplY3RzIGxvbmcgbmFtZXMsIGRpcmVjdG9yaWVzIGFuZCBjb3JydXB0IGFyY2hpdmVzOiBsb25n
  IG5hbWUiLCJ0b29sIjoiYXIiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJlcnJvciI6ImludmFsaWQifX0seyJp
  bnB1dCI6eyJhcmNoaXZlIjoiYmFkLmEiLCJtb2RlIjoiY3JlYXRlIiwicGF0aHMiOlsiZGlyIl19LCJuYW1lIjoiYXIgcmVqZWN0
  cyBsb25nIG5hbWVzLCBkaXJlY3RvcmllcyBhbmQgY29ycnVwdCBhcmNoaXZlczogZGlyZWN0b3J5IiwidG9vbCI6ImFyIiwiZXhw
  ZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo2fSwiZXJyb3IiOiJub3QtZmlsZSJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJiYWQu
  YSIsIm1vZGUiOiJjcmVhdGUifSwibmFtZSI6ImFyIHJlamVjdHMgbG9uZyBuYW1lcywgZGlyZWN0b3JpZXMgYW5kIGNvcnJ1cHQg
  YXJjaGl2ZXM6IG1pc3NpbmcgcGF0aHMiLCJ0b29sIjoiYXIiLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1dCI6eyJhcmNoaXZl
  IjoicGxhaW4iLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoiYXIgcmVqZWN0cyBsb25nIG5hbWVzLCBkaXJlY3RvcmllcyBhbmQgY29y
  cnVwdCBhcmNoaXZlczogcGxhaW4gdGV4dCIsInRvb2wiOiJhciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6N30sImVy
  cm9yIjoiYXJjaGl2ZSJ9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJjb3JydXB0IiwibW9kZSI6Imxpc3QifSwibmFtZSI6ImFyIHJl
  amVjdHMgbG9uZyBuYW1lcywgZGlyZWN0b3JpZXMgYW5kIGNvcnJ1cHQgYXJjaGl2ZXM6IGNvcnJ1cHQgaGVhZGVyIiwidG9vbCI6
  ImFyIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo4fSwiZXJyb3IiOiJhcmNoaXZlIn19XX0=
`;
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(memberArchive, mv('magic5')),
  writeLongName,
  async ({ root }): Promise<void> => {
    await fs.mkdir(path.join(root, 'dir'));
  },
  writePlain,
  writeCorrupt,
];
const Q1V: readonly unknown[] = [mv('magic2'), mv('magic1')];
defineBatchSuite(Q1, { ...{ before: Q1B, setup }, ...{ values: Q1V } });
