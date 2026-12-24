import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  outputLines,
  seed,
  setup,
} from './batch1-text-support.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { wrap } from '../../src/tools/fold.js';

const Q1: string = `
  eyJ0aXRsZSI6InNwbGl0LCBzaHVmIGFuZCBmb2xkIiwiY2FzZXMiOlt7ImlucHV0Ijp7ImlucHV0IjoiZGF0YSIsImxpbmVzIjp7
  IiR2YWx1ZSI6MH0sInByZWZpeCI6InBhcnQifSwibmFtZSI6InNwbGl0cyBieSBsaW5lcyBhbmQgYnl0ZXMgd2l0aCBzdWZmaXhl
  cyIsInRvb2wiOiJzcGxpdCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImNoZWNrIjp7IiRjaGVjayI6MH19fSx7
  ImlucHV0Ijp7ImFkZGl0aW9uYWxTdWZmaXgiOiIuY2h1bmsiLCJieXRlcyI6eyIkdmFsdWUiOjF9LCJpbnB1dCI6ImRhdGEiLCJu
  dW1lcmljIjp0cnVlLCJwcmVmaXgiOiJiIiwic3VmZml4TGVuZ3RoIjp7IiR2YWx1ZSI6MH19LCJuYW1lIjoic3BsaXRzIGEgZmls
  ZSBieSBieXRlcyB3aXRoIG51bWVyaWMgc3VmZml4ZXMiLCJ0b29sIjoic3BsaXQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZv
  cmUiOjF9LCJmaWxlIjp7ImNvbnRlbnQiOiJhXG5iIiwicGF0aCI6ImIwMC5jaHVuayJ9LCJtZXRhZGF0YSI6eyJjaHVua3MiOnsi
  JHZhbHVlIjowfX19fSx7ImlucHV0Ijp7ImlucHV0IjoiZGF0YSJ9LCJuYW1lIjoicmVqZWN0cyBhIHNwbGl0IHdpdGhvdXQgYSBz
  aXplIiwidG9vbCI6InNwbGl0IiwiZXhwZWN0IjoiaW52YWxpZCJ9LHsiaW5wdXQiOnsiYnl0ZXMiOnsiJHZhbHVlIjowfSwibGlu
  ZXMiOnsiJHZhbHVlIjoyfX0sIm5hbWUiOiJyZWplY3RzIGEgc3BsaXQgd2l0aCBib3RoIGxpbmVzIGFuZCBieXRlcyIsInRvb2wi
  OiJzcGxpdCIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0Ijp7fSwibmFtZSI6InNodWZmbGVzIHJlY29yZHMgYW5kIGhvbm9y
  cyBoZWFkQ291bnQiLCJ0b29sIjoic2h1ZiIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjF9LCJzdGRpbiI6ImFcbmJcbmNc
  biJ9fSx7ImlucHV0Ijp7ImhlYWRDb3VudCI6eyIkdmFsdWUiOjB9fSwibmFtZSI6ImxpbWl0cyBvdXRwdXQgdG8gaGVhZENvdW50
  IHJlY29yZHMiLCJ0b29sIjoic2h1ZiIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjJ9LCJzdGRpbiI6ImFcbmJcbmNcbiJ9
  fSx7ImlucHV0Ijp7Inplcm9UZXJtaW5hdGVkIjp0cnVlfSwibmFtZSI6InNodWZmbGVzIHplcm8tdGVybWluYXRlZCByZWNvcmRz
  IiwidG9vbCI6InNodWYiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjozfSwic3RkaW4iOiJhXHUwMDAwYlx1MDAwMCJ9fSx7
  ImlucHV0Ijp7fSwibmFtZSI6InNodWZmbGVzIHVudGVybWluYXRlZCByZWNvcmRzIiwidG9vbCI6InNodWYiLCJleHBlY3QiOnsi
  Y2hlY2siOnsiJGNoZWNrIjo0fSwic3RkaW4iOiJhXG5iIn19LHsiaW5wdXQiOnsid2lkdGgiOnsiJHZhbHVlIjozfX0sIm5hbWUi
  OiJmb2xkcyBsaW5lcyBieSB3aWR0aCBhbmQgc3BhY2VzIiwidG9vbCI6ImZvbGQiLCJleHBlY3QiOnsic3RkaW4iOiJhYmNkZWZn
  XG4iLCJzdGRvdXRFcXVhbHMiOiJhYmNkZVxuZmdcbiJ9fSx7ImlucHV0Ijp7InNwYWNlcyI6dHJ1ZSwid2lkdGgiOnsiJHZhbHVl
  IjozfX0sIm5hbWUiOiJmb2xkcyBhdCBzcGFjZXMiLCJ0b29sIjoiZm9sZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjV9
  LCJzdGRpbiI6ImhlbGxvIHdvcmxkXG4iLCJzdGRvdXRFcXVhbHMiOiJoZWxsbyBcbndvcmxkXG4ifX1dfQ==
`;
const seedData = seed({ data: 'a\nb\nc\n' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedData, mv('magic2'))];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result.result.metadata.files).toEqual(['partaa', 'partab']);
    expect(await fs.readFile(path.join(root, 'partaa'), 'utf8')).toBe('a\nb\n');
    expect(await fs.readFile(path.join(root, 'partab'), 'utf8')).toBe('c\n');
  },
  (result): void => {
    expect(outputLines(result).sort()).toEqual([
      'a',
      'b',
      'c',
    ]);
  },
  (result): void => {
    expect(outputLines(result)).toHaveLength(mv('magic2'));
  },
  (result): void => {
    expect(result.result.stdout.toString().replaceAll('\0', '')
      .trim()
      .split('')
      .sort()).toEqual(['a', 'b']);
  },
  (result): void => {
    expect(outputLines(result).sort()
      .join(',')).toBe('a,b');
  },
  (): void => {
    expect(wrap(
      '',
      mv('magic4'),
      false,
    )).toEqual(['']);
  },
];
const Q1V: readonly unknown[] = [...[mv('magic2'), mv('magic3')], ...[mv('magic1'), mv('magic5')]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
