import { expect, it } from 'vitest';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { FIVE } from '@/core/support/numbers/digits/five.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { KIBIBYTE } from '@/core/support/numbers/values/kibibyte.js';
import { OCTAL_022 } from '@/core/support/numbers/values/octal-022.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SEVEN } from '@/core/support/numbers/digits/seven.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWELVE } from '@/core/support/numbers/values/twelve.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('exposes common small numeric constants', (): void => {
  expect([
    TWO,
    THREE,
    FOUR,
    FIVE,
    SIX,
    SEVEN,
    EIGHT,
    TWELVE,
    SIXTEEN,
    THOUSAND,
    KIBIBYTE,
  ]).toEqual([
    Number('2'),
    Number('3'),
    Number('4'),
    Number('5'),
    Number('6'),
    Number('7'),
    Number('8'),
    Number('12'),
    Number('16'),
    Number('1000'),
    Number('1024'),
  ]);
});

it('exposes zero-like constants and the default umask', (): void => {
  expect(ZERO).toBe(Number('0'));
  expect(ONE).toBe(Number('1'));
  expect(TEN).toBe(Number('10'));
  expect(OCTAL_022).toBe(Number('0o022'));
});
