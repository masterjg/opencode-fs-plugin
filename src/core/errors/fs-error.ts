import type { CodedError } from '@/core/errors/coded-error.js';
import { CODE_PROPERTY as ERROR_CODE_PROPERTY } from '@/core/errors/code-property.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';

const ERROR_NAME = 'FsError';

/**
 * Filesystem or tool failure carrying a stable machine-readable code.
 */
export class FsError extends Error implements CodedError {
  public readonly code: FsErrorCode;

  /**
   * Creates the fs error instance.
   *
   * @param message The message input.
   * @param code The code input.
   */
  public constructor(message: string, code: FsErrorCode) {
    super(message);
    this.name = ERROR_NAME;
    this.code = code;
  }

  /**
   * Reports whether a value is an FsError-shaped object, even across module copies.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public static is(error: unknown): error is FsError {
    if (!(error instanceof Error) || error.name !== ERROR_NAME) {
      return false;
    }
    const code: unknown = Reflect.get(error, ERROR_CODE_PROPERTY);
    return typeof code === 'string';
  }
}
