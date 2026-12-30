import { CpioHeaderLayout } from '@/tools/archive/cpio/header/cpio-header-layout.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NumberRadices } from '@/core/number-radices.js';

const MAXIMUM_CPIO_FIELD_VALUE = 0xffffffff;

const MINIMUM_CPIO_FIELD_VALUE = 0;

/**
 * Formats cpio fields as eight-digit uppercase-free hexadecimal text.
 */
export class HexFieldFormatter {
  private readonly fieldRadix: number = NumberRadices.hexadecimal;

  private readonly fieldWidth: number = CpioHeaderLayout.fieldWidth;

  private readonly maximumFieldValue: number = MAXIMUM_CPIO_FIELD_VALUE;

  private readonly minimumFieldValue: number = MINIMUM_CPIO_FIELD_VALUE;

  /**
   * Formats the configured value.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public format(value: number): string {
    if (
      !Number.isInteger(value)
      || value < this.minimumFieldValue
      || value > this.maximumFieldValue
    ) {
      throw new FsError(`cpio field out of range: ${String(value)}`, 'invalid');
    }
    return value.toString(this.fieldRadix).padStart(this.fieldWidth, '0');
  }
}
