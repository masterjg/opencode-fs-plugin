import { CollectionSizes } from '@/core/collection-sizes.js';
import { CODE_PROPERTY as ERROR_CODE_PROPERTY } from '@/core/errors/code-property.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Normalizes errno values and arbitrary thrown values into FsError.
 */
export class ErrnoErrorNormalizer implements ErrorNormalizer {
  private readonly codeProperty: string = ERROR_CODE_PROPERTY;

  private readonly errnoCodes: ReadonlyMap<string, FsErrorCode> = new Map<string, FsErrorCode>([
    ['EACCES', 'access'],
    ['EEXIST', 'exists'],
    ['EISDIR', 'not-file'],
    ['ENOENT', 'not-found'],
    ['ENOTDIR', 'not-found'],
    ['ENOTEMPTY', 'not-empty'],
    ['EPERM', 'access'],
    ['ESRCH', 'not-found'],
    ['EXDEV', 'cross-device'],
  ]);

  private readonly scalarTypes: ReadonlySet<string> = new Set([
    'bigint',
    'boolean',
    'number',
  ]);

  /**
   * Handles the error message operation.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  private static errorMessage(error: Ro<Error>): string {
    return error.message.length > CollectionSizes.empty ? error.message : error.name;
  }

  /**
   * Handles the code operation.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public code(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !(this.codeProperty in error)) {
      return NO_VALUE;
    }
    const value: unknown = Reflect.get(error, this.codeProperty);
    return typeof value === 'string' ? value : NO_VALUE;
  }

  /**
   * Handles the from operation.
   *
   * @param error The error input.
   * @param fallback The fallback input.
   * @returns The resulting value.
   */
  public from(error: unknown, fallback: FsErrorCode = 'io'): FsError {
    const code: string | undefined = this.code(error);
    const mapped: FsErrorCode | undefined = typeof code === 'undefined'
      ? NO_VALUE
      : this.errnoCodes.get(code);
    return new FsError(this.message(error), mapped ?? fallback);
  }

  /**
   * Checks the missing condition.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public isMissing(error: unknown): boolean {
    const code: string | undefined = this.code(error);
    return code === 'ENOENT' || code === 'ENOTDIR';
  }

  /**
   * Handles the message operation.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public message(error: unknown): string {
    if (error instanceof Error) {
      return ErrnoErrorNormalizer.errorMessage(error);
    }
    if (error === null) {
      return 'null';
    }
    if (typeof error === 'object') {
      return Object.prototype.toString.call(error);
    }
    return this.scalarMessage(error);
  }

  /**
   * Checks the scalar condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private isScalar(value: unknown): value is number | boolean | bigint {
    return this.scalarTypes.has(typeof value);
  }

  /**
   * Handles the scalar message operation.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  private scalarMessage(error: unknown): string {
    if (typeof error === 'function') {
      return error.name;
    }
    if (typeof error === 'symbol') {
      return error.description ?? 'Symbol';
    }
    if (typeof error === 'string') {
      return error;
    }
    if (this.isScalar(error)) {
      return error.toString();
    }
    return 'undefined';
  }
}
