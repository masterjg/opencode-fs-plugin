import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  defineBatchSuite,
  repeatHooks,
  sandboxSetup,
  writeHook,
} from './batch1-suite.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const setup = sandboxSetup('fs-batch1-owner-dd-');

const Q1: string = `
  eyJ0aXRsZSI6Im93bmVyIGFuZCBkZCBjYXNlcyIsImNhc2VzIjpbeyJpbnB1dCI6eyJibG9ja1NpemUiOnsiJHZhbHVlIjowfSwi
  Y291bnQiOnsiJHZhbHVlIjoxfSwiaW5wdXQiOiJpbiIsIm91dHB1dCI6Im91dCJ9LCJuYW1lIjoiY29waWVzIGJsb2NrcyB3aXRo
  IGNvdW50IiwidG9vbCI6ImRkIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwiZmlsZSI6eyJjb250ZW50IjoiMDEy
  MzQ1NjciLCJwYXRoIjoib3V0In0sIm1ldGFkYXRhIjp7ImJ5dGVzIjp7IiR2YWx1ZSI6Mn0sInJlY29yZHMiOnsiJHZhbHVlIjox
  fX19fSx7ImlucHV0Ijp7ImJsb2NrU2l6ZSI6eyIkdmFsdWUiOjB9LCJjb3VudCI6eyIkdmFsdWUiOjN9LCJpbnB1dCI6ImluIiwi
  b3V0cHV0Ijoic2tpcCIsInNraXAiOnsiJHZhbHVlIjozfX0sIm5hbWUiOiJjb3BpZXMgYmxvY2tzIHdpdGggc2tpcCIsInRvb2wi
  OiJkZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImZpbGUiOnsiY29udGVudCI6IjQ1NjciLCJwYXRoIjoic2tp
  cCJ9fX0seyJpbnB1dCI6eyJibG9ja1NpemUiOnsiJHZhbHVlIjoxfSwiY291bnQiOnsiJHZhbHVlIjozfSwiaW5wdXQiOiJpbiIs
  Im91dHB1dCI6InNlZWsiLCJzZWVrIjp7IiR2YWx1ZSI6M319LCJuYW1lIjoic2Vla3Mgb3ZlciB0aGUgb3V0cHV0IiwidG9vbCI6
  ImRkIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsiYmxv
  Y2tTaXplIjp7IiR2YWx1ZSI6MH0sImNvdW50Ijp7IiR2YWx1ZSI6M30sImlucHV0IjoiaW4iLCJzdGF0dXMiOnRydWV9LCJuYW1l
  IjoicHJpbnRzIGJsb2NrIHN0YXR1cyIsInRvb2wiOiJkZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6M30sInN0ZG91
  dENvbnRhaW5zIjoiYnl0ZXMgY29waWVkIn19LHsiaW5wdXQiOnsiYmxvY2tTaXplIjp7IiR2YWx1ZSI6MX19LCJuYW1lIjoiY29w
  aWVzIHN0ZGluIHRvIHN0ZG91dCIsInRvb2wiOiJkZCIsImV4cGVjdCI6eyJzdGRpbiI6ImFiY2RlZiIsInN0ZG91dEVxdWFscyI6
  ImFiY2RlZiJ9fSx7ImlucHV0Ijp7fSwibmFtZSI6InJlamVjdHMgYSBtaXNzaW5nIGJsb2NrIHNpemUiLCJ0b29sIjoiZGQiLCJl
  eHBlY3QiOiJpbnZhbGlkIn1dfQ==
`;
const seedIn = writeHook({ in: '0123456789' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedIn, mv('magic4'))];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    const seek: Buffer = await fs.readFile(path.join(root, 'seek'));
    expect(seek.subarray(mv('magic0'), mv('magic2'))).toEqual(Buffer.alloc(mv('magic2')));
  },
];
const Q1V: readonly unknown[] = [...[mv('magic4'), mv('magic2')], ...[mv('magic8'), mv('magic1')]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
