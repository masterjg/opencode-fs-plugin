
import { FOUR } from '@/core/support/numbers/digits/four.js';

/** Four-byte cpio field padding calculator. */
export class FourByteCpioPadding {
  private readonly alignment: number = FOUR;

  public padding(value: number): number {
    const remainder: number = value % this.alignment;
    return (this.alignment - remainder) % this.alignment;
  }
}
