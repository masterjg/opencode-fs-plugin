import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import type { Ro } from '@/core/readonly/ro.js';

const DEFAULT_FALLBACK: FsErrorCode = 'io';

/**
 * Fs call runner that normalizes unknown failures through an error mapper.
 */
export class ErrorMappingFsCallRunner implements FsCallRunner {
  private readonly defaultFallback: FsErrorCode = DEFAULT_FALLBACK;

  private readonly errors: Ro<ErrorNormalizer>;

  /**
   * Creates the error mapping fs call runner instance.
   *
   * @param errors The errors input.
   */
  public constructor(errors: Ro<ErrorNormalizer>) {
    this.errors = errors;
  }

  /**
   * Runs the configured value.
   *
   * @param call The call input.
   * @param fallback The fallback input.
   * @returns The resulting value.
   */
  public async run<T>(
    call: () => Promise<T>,
    fallback: FsErrorCode = this.defaultFallback,
  ): Promise<T> {
    try {
      return await call();
    } catch (error: unknown) {
      throw this.errors.from(error, fallback);
    }
  }
}
