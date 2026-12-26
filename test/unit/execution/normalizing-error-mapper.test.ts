import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';

it('maps unknown failures through the injected normalizer', (): void => {
  const mapper = new NormalizingErrorMapper(new ErrnoErrorNormalizer());
  const errno: FsError = mapper.map(Object.assign(new Error('gone'), { code: 'ENOENT' }));
  expect(errno).toBeInstanceOf(FsError);
  expect(errno.code).toBe('not-found');
  expect(errno.message).toBe('gone');
  const plain: FsError = mapper.map('plain failure');
  expect(plain.code).toBe('io');
  expect(plain.message).toBe('plain failure');
});
