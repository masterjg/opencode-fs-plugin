import type { Header as ArHeader } from '@/tools/archive/ar/header.js';
import { ArHeaderLayout } from '@/tools/archive/ar/ar-header-layout.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NumberRadices } from '@/core/number-radices.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const HEADER_END = '`\n';

const MTIME_START = ArHeaderLayout.nameWidth;

const MTIME_END = MTIME_START + ArHeaderLayout.timeWidth;

const UID_START = MTIME_END;

const UID_END = UID_START + ArHeaderLayout.idWidth;

const GID_START = UID_END;

const GID_END = GID_START + ArHeaderLayout.idWidth;

const MODE_START = GID_END;

const MODE_END = MODE_START + ArHeaderLayout.modeWidth;

const SIZE_START = MODE_END;

const SIZE_END = SIZE_START + ArHeaderLayout.sizeWidth;

const HEADER_END_START = SIZE_END;

const HEADER_END_END = ArHeaderLayout.headerLength;

const DECIMAL_FIELD: RegExp = /^\d+$/u;

const OCTAL_FIELD: RegExp = /^[0-7]+$/u;

const EMPTY = '';

const TRAILING_SLASH: RegExp = /\/$/u;

const DEFAULT_MEMBER_MODE = 0o644;

const BLANK_NUMERIC_FIELD_VALUE = 0;

/**
 * Parses Unix ar header fields with strict decimal and octal validation.
 */
export class HeaderParser {
  private readonly decimalField: RegExp = DECIMAL_FIELD;

  private readonly defaultMode: number = DEFAULT_MEMBER_MODE;

  private readonly endRange: readonly [number, number] = [HEADER_END_START, HEADER_END_END];

  private readonly gidRange: readonly [number, number] = [GID_START, GID_END];

  private readonly headerEnd: string = HEADER_END;

  private readonly modeRange: readonly [number, number] = [MODE_START, MODE_END];

  private readonly mtimeRange: readonly [number, number] = [MTIME_START, MTIME_END];

  private readonly octalField: RegExp = OCTAL_FIELD;

  private readonly sizeRange: readonly [number, number] = [SIZE_START, SIZE_END];

  private readonly trailingSlash: RegExp = TRAILING_SLASH;

  private readonly uidRange: readonly [number, number] = [UID_START, UID_END];

  /**
   * Parses the configured value.
   *
   * @param header The header input.
   * @returns The resulting value.
   */
  public parse(header: string): ArHeader {
    if (header.slice(...this.endRange) !== this.headerEnd) {
      throw new FsError('Corrupt ar header.', 'archive');
    }
    return {
      gid: this.decimal(
        header.slice(...this.gidRange),
        'gid',
        true,
      ),
      mode: this.octal(header.slice(...this.modeRange)),
      mtime: this.decimal(
        header.slice(...this.mtimeRange),
        'mtime',
        true,
      ),
      name: header.slice(SequenceIndexes.first, ArHeaderLayout.nameWidth).trim()
        .replace(this.trailingSlash, EMPTY),
      size: this.decimal(
        header.slice(...this.sizeRange),
        'size',
        false,
      ),
      uid: this.decimal(
        header.slice(...this.uidRange),
        'uid',
        true,
      ),
    };
  }

  /**
   * Handles the decimal operation.
   *
   * @param field The field input.
   * @param label The label input.
   * @param blankDefault The blank default input.
   * @returns The resulting value.
   */
  private decimal(field: string, label: string, blankDefault: boolean): number {
    const text: string = field.trim();
    if (text === EMPTY) {
      if (blankDefault) {
        return BLANK_NUMERIC_FIELD_VALUE;
      }
      throw new FsError(`Invalid ar ${label} field.`, 'archive');
    }
    if (!this.decimalField.test(text)) {
      throw new FsError(`Invalid ar ${label} field.`, 'archive');
    }
    return Number.parseInt(text, NumberRadices.decimal);
  }

  /**
   * Handles the octal operation.
   *
   * @param field The field input.
   * @returns The resulting value.
   */
  private octal(field: string): number {
    const text: string = field.trim();
    if (text === EMPTY) {
      return this.defaultMode;
    }
    if (!this.octalField.test(text)) {
      throw new FsError('Invalid ar mode field.', 'archive');
    }
    return Number.parseInt(text, NumberRadices.octal);
  }
}
