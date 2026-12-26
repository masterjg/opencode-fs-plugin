import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import { FsError } from '../support/errors/fs-error.js';
import type { Ro } from '../support/readonly/ro.js';

/** Executes one filesystem metadata call and maps failures into stable FsError values. */
export const readStats = async function readStats<T>(
  errors: Ro<ErrorNormalizer>,
  call: (target: string) => Promise<T>,
  full: string,
  label: string,
): Promise<T> {
  try {
    return await call(full);
  } catch (error: unknown) {
    if (errors.isMissing(error)) {
      throw new FsError(`Not found: "${label}"`, 'not-found');
    }
    throw errors.from(error, 'access');
  }
};
