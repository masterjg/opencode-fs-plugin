import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { Values } from '@/core/support/numbers/values.js';

const HEX_FFFFFFFF = 0xffffffff;

/** Formats cpio fields as eight-digit uppercase-free hexadecimal text. */
export class HexFieldFormatter {
  private readonly maximum: number = HEX_FFFFFFFF;

  private readonly minimum: number = Digits.zero;

  private readonly radix: number = Values.sixteen;

  private readonly width: number = Digits.eight;

  public format(value: number): string {
    if (!Number.isInteger(value) || value < this.minimum || value > this.maximum) {
      throw new FsError(`cpio field out of range: ${String(value)}`, 'invalid');
    }
    return value.toString(this.radix).padStart(this.width, '0');
  }
}
