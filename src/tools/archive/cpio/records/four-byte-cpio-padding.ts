const CPIO_PADDING_ALIGNMENT = 4;

/** Four-byte cpio field padding calculator. */
export class FourByteCpioPadding {
  private readonly paddingAlignment: number = CPIO_PADDING_ALIGNMENT;

  public padding(value: number): number {
    const remainder: number = value % this.paddingAlignment;
    return (this.paddingAlignment - remainder) % this.paddingAlignment;
  }
}
