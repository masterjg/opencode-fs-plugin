
import { SIX } from '@/core/support/numbers/digits/six.js';

/** Prefixes cat lines with a six-column, right-aligned line number. */
export class CatLineNumberer {
  private readonly width: number = SIX;

  public number(text: string, count: number): string {
    return `${String(count).padStart(this.width)}\t${text}`;
  }
}
