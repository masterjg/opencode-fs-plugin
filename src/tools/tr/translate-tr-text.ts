import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import type { TrInput } from './tr-input.js';
import type { TrTextTranslation } from './tr-text-translation.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Translates, deletes, and squeezes tr characters using Unicode code points. */
export class TrTextTranslator implements TrTextTranslation {
  private readonly one: number = ONE;

  private readonly text: Ro<TextUtilities>;

  private readonly zero: number = ZERO;

  public constructor(text: Ro<TextUtilities>) {
    this.text = text;
  }

  public translate(
    text: string,
    source: readonly string[],
    replacement: readonly string[],
    options: Ro<TrInput>,
  ): string {
    if (options.delete ?? false) {
      return this.deleteChars(text, source);
    }
    return this.translateChars(
      text,
      source,
      replacement,
      options.squeeze ?? false,
    );
  }

  private deleteChars(text: string, source: readonly string[]): string {
    let output: string = '';
    for (const char of this.text.codePoints(text)) {
      if (!source.includes(char)) {
        output += char;
      }
    }
    return output;
  }

  private mapChar(char: string, source: readonly string[], replacement: readonly string[]): string {
    const index: number = source.indexOf(char);
    if (index < this.zero) {
      return char;
    }
    const mapped: string | undefined = replacement[Math.min(
      index,
      replacement.length - this.one,
    )];
    return mapped ?? char;
  }

  private translateChars(
    text: string,
    source: readonly string[],
    replacement: readonly string[],
    squeeze: boolean,
  ): string {
    let output: string = '';
    let previous: string = '';
    for (const char of this.text.codePoints(text)) {
      const mapped: string = this.mapChar(
        char,
        source,
        replacement,
      );
      const repeated: boolean = squeeze && mapped === previous && source.includes(char);
      if (repeated) {
        continue;
      }
      output += mapped;
      previous = mapped;
    }
    return output;
  }
}
