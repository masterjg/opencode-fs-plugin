import type { CatLineNumbering } from './cat-line-numbering.js';
import { SIX } from '@/core/support/numbers/six.js';

/** Prefixes cat lines with a six-column, right-aligned line number. */
export class CatLineNumberer implements CatLineNumbering {
  private readonly width: number = SIX;

  public number(text: string, count: number): string {
    return `${String(count).padStart(this.width)}  ${text}`;
  }
}
