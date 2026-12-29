import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { Values } from '@/core/support/numbers/values.js';

it('exposes common small numeric constants', (): void => {
  expect([
    Digits.two,
    Digits.three,
    Digits.four,
    Digits.five,
    Digits.six,
    Digits.seven,
    Digits.eight,
    Values.twelve,
    Values.sixteen,
    Values.thousand,
    Values.kibibyte,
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
  expect(Digits.zero).toBe(Number('0'));
  expect(Digits.one).toBe(Number('1'));
  expect(Values.ten).toBe(Number('10'));
  expect(Values.octal022).toBe(Number('0o022'));
});
