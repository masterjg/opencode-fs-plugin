import { Digits } from '@/core/support/numbers/digits.js';

/** Four-byte cpio field padding calculator. */
export class FourByteCpioPadding {
  private readonly alignment: number = Digits.four;

  public padding(value: number): number {
    const remainder: number = value % this.alignment;
    return (this.alignment - remainder) % this.alignment;
  }
}
