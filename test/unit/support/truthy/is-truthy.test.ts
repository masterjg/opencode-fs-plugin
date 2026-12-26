import { expect, it } from 'vitest';
import { isTruthy } from '@/core/support/truthy/is-truthy.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('evaluates truthiness for primitives', (): void => {
  expect([
    isTruthy(NO_VALUE),
    isTruthy(null),
    isTruthy(true),
    isTruthy(false),
    isTruthy(''),
    isTruthy('x'),
  ]).toEqual([
    false,
    false,
    true,
    false,
    false,
    true,
  ]);
});

it('evaluates truthiness for numbers, bigints, and objects', (): void => {
  expect([
    isTruthy(ZERO),
    isTruthy(ONE),
    isTruthy(Number.NaN),
    isTruthy({}),
    isTruthy(BigInt(ZERO)),
    isTruthy(BigInt(ONE)),
  ]).toEqual([
    false,
    true,
    false,
    true,
    false,
    true,
  ]);
});
