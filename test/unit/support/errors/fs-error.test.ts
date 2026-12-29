import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';

it('exposes a stable name, message, and code', (): void => {
  const error = new FsError('broken', 'invalid');
  expect(error).toBeInstanceOf(Error);
  expect(error.name).toBe('FsError');
  expect(error.message).toBe('broken');
  expect(error.code).toBe('invalid');
});

it('recognizes local and foreign FsError-shaped failures', (): void => {
  const foreign = Object.assign(new Error('missing'), {
    code: 'not-found',
    name: 'FsError',
  });
  const invalidCode = Object.assign(new Error('broken'), {
    code: true,
    name: 'FsError',
  });
  const local: unknown = new FsError('broken', 'invalid');
  expect(FsError.is(local)).toBe(true);
  expect(FsError.is(foreign)).toBe(true);
  expect(FsError.is(invalidCode)).toBe(false);
  expect(FsError.is(new Error('plain'))).toBe(false);
  expect(FsError.is({ code: 'not-found', name: 'FsError' })).toBe(false);
});
