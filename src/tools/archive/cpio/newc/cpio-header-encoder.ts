
import { HexFieldFormatter as CpioHexFieldFormatter } from '@/tools/archive/cpio/records/hex-field-formatter.js';
import type { Ro } from '@/core/readonly/ro.js';

const MAGIC = '070701';

/**
 * Encodes newc cpio headers as ASCII magic plus formatted hex fields.
 */
export class CpioHeaderEncoder {
  private readonly fields: CpioHexFieldFormatter;

  private readonly magic: string = MAGIC;

  /**
   * Creates the cpio header encoder instance.
   *
   * @param fields The fields input.
   */
  public constructor(fields: CpioHexFieldFormatter = new CpioHexFieldFormatter()) {
    this.fields = fields;
  }

  /**
   * Handles the encode operation.
   *
   * @param values The values input.
   * @returns The resulting value.
   */
  public encode(values: Ro<readonly number[]>): Buffer {
    const parts: string[] = [
      this.magic,
      ...values.map((value: number): string => this.fields.format(value)),
    ];
    return Buffer.from(parts.join(''), 'ascii');
  }
}
