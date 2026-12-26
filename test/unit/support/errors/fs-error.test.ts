import { expect, it } from 'vitest';
import { FsError } from '../../../../src/core/support/errors/fs-error.js';

it('exposes a stable name, message, and code', (): void => {
  const error = new FsError('broken', 'invalid');
  expect(error).toBeInstanceOf(Error);
  expect(error.name).toBe('FsError');
  expect(error.message).toBe('broken');
  expect(error.code).toBe('invalid');
});
