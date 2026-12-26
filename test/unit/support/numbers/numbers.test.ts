import { expect, it } from 'vitest';
import { BIGINT_ZERO } from '@/core/support/numbers/bigint-zero.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { OCTAL_022 } from '@/core/support/numbers/octal-022.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SEVEN } from '@/core/support/numbers/seven.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWELVE } from '@/core/support/numbers/twelve.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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
  expect(BIGINT_ZERO).toBe(BigInt('0'));
  expect(ZERO).toBe(Number('0'));
  expect(ONE).toBe(Number('1'));
  expect(TEN).toBe(Number('10'));
  expect(OCTAL_022).toBe(Number('0o022'));
});
