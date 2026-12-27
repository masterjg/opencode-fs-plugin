import type { ArHeader } from './ar-header.js';
import type { ArHeaderParsing } from './ar-header-parsing.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HEADER_END = '`\n';
const NAME_WIDTH = 16;
const MTIME_START = 16;
const MTIME_END = 28;
const UID_START = 28;
const UID_END = 34;
const GID_START = 34;
const GID_END = 40;
const MODE_START = 40;
const MODE_END = 48;
const SIZE_START = 48;
const SIZE_END = 58;
const HEADER_END_START = 58;
const HEADER_END_END = 60;
const DECIMAL_FIELD: RegExp = /^\d+$/u;
const OCTAL_FIELD: RegExp = /^[0-7]+$/u;
const RADIX_DECIMAL = 10;
const RADIX_OCTAL = 8;
const EMPTY = '';
const TRAILING_SLASH: RegExp = /\/$/u;
const DEFAULT_MODE = 0o644;

/** Parses Unix ar header fields with strict decimal and octal validation. */
export class ArHeaderParser implements ArHeaderParsing {
  private readonly decimalField: RegExp = DECIMAL_FIELD;

  private readonly decimalRadix: number = RADIX_DECIMAL;

  private readonly defaultMode: number = DEFAULT_MODE;

  private readonly endRange: readonly [number, number] = [HEADER_END_START, HEADER_END_END];

  private readonly gidRange: readonly [number, number] = [GID_START, GID_END];

  private readonly headerEnd: string = HEADER_END;

  private readonly modeRange: readonly [number, number] = [MODE_START, MODE_END];

  private readonly mtimeRange: readonly [number, number] = [MTIME_START, MTIME_END];

  private readonly nameWidth: number = NAME_WIDTH;

  private readonly octalField: RegExp = OCTAL_FIELD;

  private readonly octalRadix: number = RADIX_OCTAL;

  private readonly sizeRange: readonly [number, number] = [SIZE_START, SIZE_END];

  private readonly trailingSlash: RegExp = TRAILING_SLASH;

  private readonly uidRange: readonly [number, number] = [UID_START, UID_END];

  private readonly zero: number = ZERO;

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
      name: header.slice(this.zero, this.nameWidth).trim()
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

  private decimal(field: string, label: string, blankDefault: boolean): number {
    const text: string = field.trim();
    if (text === EMPTY) {
      if (blankDefault) {
        return this.zero;
      }
      throw new FsError(`Invalid ar ${label} field.`, 'archive');
    }
    if (!this.decimalField.test(text)) {
      throw new FsError(`Invalid ar ${label} field.`, 'archive');
    }
    return Number.parseInt(text, this.decimalRadix);
  }

  private octal(field: string): number {
    const text: string = field.trim();
    if (text === EMPTY) {
      return this.defaultMode;
    }
    if (!this.octalField.test(text)) {
      throw new FsError('Invalid ar mode field.', 'archive');
    }
    return Number.parseInt(text, this.octalRadix);
  }
}
