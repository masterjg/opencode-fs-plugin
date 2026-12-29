
const MINIMUM_WRAPPING_WIDTH = 0;

const NEWLINE = '\n';

/** Wraps encoded base64 text at the requested line width. */
export class LineWrapper {
  private readonly newline: string = NEWLINE;

  public wrap(encoded: string, width: number): string {
    if (width > MINIMUM_WRAPPING_WIDTH) {
      const pattern = new RegExp(`.{1,${String(width)}}`, 'gu');
      return encoded.replace(pattern, `$&${this.newline}`);
    }
    return `${encoded}${this.newline}`;
  }
}
