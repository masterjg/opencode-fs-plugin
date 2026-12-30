import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';

const NUMERIC_VALUE = 1;

it('extracts error codes and detects missing paths', (): void => {
  const normalizer = new ErrnoErrorNormalizer();
  expect(normalizer.code({ code: 'ENOENT' })).toBe('ENOENT');
  expect(normalizer.code({ code: NUMERIC_VALUE })).toBeUndefined();
  expect(normalizer.code(null)).toBeUndefined();
  expect(normalizer.code('ENOENT')).toBeUndefined();
  expect(normalizer.isMissing({ code: 'ENOENT' })).toBe(true);
  expect(normalizer.isMissing({ code: 'ENOTDIR' })).toBe(true);
  expect(normalizer.isMissing({ code: 'EACCES' })).toBe(false);
  expect(normalizer.isMissing('ENOENT')).toBe(false);
});

it('formats messages for every thrown value shape', (): void => {
  const normalizer = new ErrnoErrorNormalizer();
  expect(normalizer.message(new Error('boom'))).toBe('boom');
  const unnamed = new Error('');
  unnamed.name = 'NamedError';
  expect(normalizer.message(unnamed)).toBe('NamedError');
  expect(normalizer.message(null)).toBe('null');
  expect(normalizer.message({})).toBe('[object Object]');

  /**
   * Handles the named operation.
   *
   * @returns The resulting value.
   */
  const named = function named(): undefined {
    return NO_VALUE;
  };
  expect(normalizer.message(named)).toBe('named');
  expect(normalizer.message(Symbol('tag'))).toBe('tag');
  expect(normalizer.message(Symbol(NO_VALUE))).toBe('Symbol');
  expect(normalizer.message('text')).toBe('text');
  expect(normalizer.message(NUMERIC_VALUE)).toBe('1');
  expect(normalizer.message(true)).toBe('true');
  expect(normalizer.message(BigInt(NUMERIC_VALUE))).toBe('1');
  expect(normalizer.message(NO_VALUE)).toBe('undefined');
});

it('maps errno failures and fallbacks to FsError', (): void => {
  const normalizer = new ErrnoErrorNormalizer();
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
