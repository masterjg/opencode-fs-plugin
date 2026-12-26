import { expect, it } from 'vitest';
import { DefaultErrorMapper } from '../../../src/core/execution/default-error-mapper.js';
import { DefaultErrorNormalizer } from '../../../src/core/support/errors/default-error-normalizer.js';
import { FsError } from '../../../src/core/support/errors/fs-error.js';

it('maps unknown failures through the injected normalizer', (): void => {
  const mapper = new DefaultErrorMapper(new DefaultErrorNormalizer());
  const errno: FsError = mapper.map(Object.assign(new Error('gone'), { code: 'ENOENT' }));
  expect(errno).toBeInstanceOf(FsError);
  expect(errno.code).toBe('not-found');
  expect(errno.message).toBe('gone');
  const plain: FsError = mapper.map('plain failure');
  expect(plain.code).toBe('io');
  expect(plain.message).toBe('plain failure');
});
