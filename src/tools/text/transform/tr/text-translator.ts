import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as TrInput } from '@/tools/text/transform/tr/input.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/** Translates, deletes, and squeezes tr characters using Unicode code points. */
export class TextTranslator {
  private readonly text: Ro<UnicodeTextUtilities>;

  public constructor(text: Ro<UnicodeTextUtilities>) {
    this.text = text;
  }

  private static mapChar(char: string, source: readonly string[], replacement: readonly string[]): string {
    const index: number = source.indexOf(char);
    if (index < SequenceIndexes.first) {
      return char;
    }
    const mapped: string | undefined = replacement[Math.min(
      index,
      replacement.length + SequenceIndexes.previous,
    )];
    return mapped ?? char;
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

  private translateChars(
    text: string,
    source: readonly string[],
    replacement: readonly string[],
    squeeze: boolean,
  ): string {
    let output: string = '';
    let previous: string = '';
    for (const char of this.text.codePoints(text)) {
      const mapped: string = TextTranslator.mapChar(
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
