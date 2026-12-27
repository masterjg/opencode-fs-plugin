import type { CpioFieldFormatting } from './cpio-field-formatting.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HEX_FFFFFFFF = 0xffffffff;

/** Formats cpio fields as eight-digit uppercase-free hexadecimal text. */
export class CpioHexFieldFormatter implements CpioFieldFormatting {
  private readonly maximum: number = HEX_FFFFFFFF;

  private readonly minimum: number = ZERO;

  private readonly radix: number = SIXTEEN;

  private readonly width: number = EIGHT;

  public format(value: number): string {
    if (!Number.isInteger(value) || value < this.minimum || value > this.maximum) {
      throw new FsError(`cpio field out of range: ${String(value)}`, 'invalid');
    }
    return value.toString(this.radix).padStart(this.width, '0');
  }
}
