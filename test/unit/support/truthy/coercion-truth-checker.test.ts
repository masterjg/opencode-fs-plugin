import { expect, it } from 'vitest';
import { CoercionTruthChecker } from '@/core/support/truthy/coercion-truth-checker.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const truthy = new CoercionTruthChecker();

it('evaluates truthiness for primitives', (): void => {
  expect([
    truthy.check(NO_VALUE),
    truthy.check(null),
    truthy.check(true),
    truthy.check(false),
    truthy.check(''),
    truthy.check('x'),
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
    truthy.check(ZERO),
    truthy.check(ONE),
    truthy.check(Number.NaN),
    truthy.check({}),
    truthy.check(BigInt(ZERO)),
    truthy.check(BigInt(ONE)),
  ]).toEqual([
    false,
    true,
    false,
    true,
    false,
    true,
  ]);
});
