
import { HexFieldFormatter as CpioHexFieldFormatter } from '../records/hex-field-formatter.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const MAGIC = '070701';

/** Encodes newc cpio headers as ASCII magic plus formatted hex fields. */
export class CpioHeaderEncoder {
  private readonly fields: CpioHexFieldFormatter;

  private readonly magic: string = MAGIC;

  public constructor(fields: CpioHexFieldFormatter = new CpioHexFieldFormatter()) {
    this.fields = fields;
  }

  public encode(values: Ro<readonly number[]>): Buffer {
    const parts: string[] = [
      this.magic,
      ...values.map((value: number): string => this.fields.format(value)),
    ];
    return Buffer.from(parts.join(''), 'ascii');
  }
}
