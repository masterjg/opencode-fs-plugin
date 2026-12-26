import { expect, it } from 'vitest';
import { DefaultErrorNormalizer } from '../../../../src/core/support/errors/default-error-normalizer.js';
import { FsError } from '../../../../src/core/support/errors/fs-error.js';
import { NO_VALUE } from '../../../../src/core/support/absent/no-value.js';
import { ONE } from '../../../../src/core/support/numbers/one.js';

it('extracts error codes and detects missing paths', (): void => {
  const normalizer = new DefaultErrorNormalizer();
  expect(normalizer.code({ code: 'ENOENT' })).toBe('ENOENT');
  expect(normalizer.code({ code: ONE })).toBeUndefined();
  expect(normalizer.code(null)).toBeUndefined();
  expect(normalizer.code('ENOENT')).toBeUndefined();
  expect(normalizer.isMissing({ code: 'ENOENT' })).toBe(true);
  expect(normalizer.isMissing({ code: 'ENOTDIR' })).toBe(true);
  expect(normalizer.isMissing({ code: 'EACCES' })).toBe(false);
  expect(normalizer.isMissing('ENOENT')).toBe(false);
});

it('formats messages for every thrown value shape', (): void => {
  const normalizer = new DefaultErrorNormalizer();
  expect(normalizer.message(new Error('boom'))).toBe('boom');
  const unnamed = new Error('');
  unnamed.name = 'NamedError';
  expect(normalizer.message(unnamed)).toBe('NamedError');
  expect(normalizer.message(null)).toBe('null');
  expect(normalizer.message({})).toBe('[object Object]');
  const named = function named(): undefined {
    return NO_VALUE;
  };
  expect(normalizer.message(named)).toBe('named');
  expect(normalizer.message(Symbol('tag'))).toBe('tag');
  expect(normalizer.message(Symbol(NO_VALUE))).toBe('Symbol');
  expect(normalizer.message('text')).toBe('text');
  expect(normalizer.message(ONE)).toBe('1');
  expect(normalizer.message(true)).toBe('true');
  expect(normalizer.message(BigInt(ONE))).toBe('1');
  expect(normalizer.message(NO_VALUE)).toBe('undefined');
});

it('maps errno failures and fallbacks to FsError', (): void => {
  const normalizer = new DefaultErrorNormalizer();
  const missing = normalizer.from(Object.assign(new Error('missing'), { code: 'ENOENT' }));
  expect(missing).toBeInstanceOf(FsError);
  expect(missing.code).toBe('not-found');
  expect(missing.message).toBe('missing');
  const denied = normalizer.from(Object.assign(new Error('denied'), { code: 'EACCES' }));
  expect(denied.code).toBe('access');
  const unknown = normalizer.from(Object.assign(new Error('unknown'), { code: 'EFAIL' }));
  expect(unknown.code).toBe('io');
  const fallback = normalizer.from(new Error('plain'), 'invalid');
  expect(fallback.code).toBe('invalid');
  expect(fallback.message).toBe('plain');
});
