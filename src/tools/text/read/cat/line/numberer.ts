import { Digits } from '@/core/support/numbers/digits.js';

/** Prefixes cat lines with a six-column, right-aligned line number. */
export class Numberer {
  private readonly width: number = Digits.six;

  public number(text: string, count: number): string {
    return `${String(count).padStart(this.width)}\t${text}`;
  }
}
