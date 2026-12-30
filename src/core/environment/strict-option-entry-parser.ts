import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';

const NUL_BYTE = '\0';

/**
 * Strict option-array and non-empty entry validator.
 */
export class StrictOptionEntryParser {
  private readonly empty: readonly unknown[] = [];

  private readonly nulByte: string = NUL_BYTE;

  /**
   * Handles the entries operation.
   *
   * @param raw The raw input.
   * @param message The message input.
   * @returns The resulting value.
   */
  public entries(raw: unknown, message: string): readonly unknown[] {
    if (typeof raw === 'undefined') {
      return this.empty;
    }
    if (!Array.isArray(raw)) {
      throw new FsError(message, 'invalid');
    }
    return raw;
  }

  /**
   * Handles the string operation.
   *
   * @param value The value input.
   * @param option The option input.
   * @returns The resulting value.
   */
  public string(value: unknown, option: string): string {
    if (typeof value !== 'string' || value.length === CollectionSizes.empty) {
      throw new FsError(`${option} entries must be non-empty strings.`, 'invalid');
    }
    if (value.includes(this.nulByte)) {
      throw new FsError(`${option} entries must not contain NUL bytes.`, 'invalid');
    }
    return value;
  }
}
