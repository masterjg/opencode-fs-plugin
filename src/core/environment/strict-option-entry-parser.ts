import { FsError } from '../support/errors/fs-error.js';
import type { OptionEntryParser } from './option-entry-parser.js';
import { ZERO } from '../support/numbers/zero.js';

const NUL_BYTE = '\0';

/** Strict option-array and non-empty entry validator. */
export class StrictOptionEntryParser implements OptionEntryParser {
  private readonly empty: readonly unknown[] = [];

  private readonly nulByte: string = NUL_BYTE;

  private readonly zero: number = ZERO;

  public entries(raw: unknown, message: string): readonly unknown[] {
    if (typeof raw === 'undefined') {
      return this.empty;
    }
    if (!Array.isArray(raw)) {
      throw new FsError(message, 'invalid');
    }
    return raw;
  }

  public string(value: unknown, option: string): string {
    if (typeof value !== 'string' || value.length === this.zero) {
      throw new FsError(`${option} entries must be non-empty strings.`, 'invalid');
    }
    if (value.includes(this.nulByte)) {
      throw new FsError(`${option} entries must not contain NUL bytes.`, 'invalid');
    }
    return value;
  }
}
