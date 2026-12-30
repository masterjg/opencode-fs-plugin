import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Input as TrInput } from '@/tools/text/transform/tr/input.js';
import type { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Translates, deletes, and squeezes tr characters using Unicode code points.
 */
export class TextTranslator {
  private readonly text: Ro<UnicodeTextUtilities>;

  /**
   * Creates the text translator instance.
   *
   * @param text The text input.
   */
  public constructor(text: Ro<UnicodeTextUtilities>) {
    this.text = text;
  }

  /**
   * Maps the char.
   *
   * @param char The char input.
   * @param source The source input.
   * @param replacement The replacement input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the translate operation.
   *
   * @param text The text input.
   * @param source The source input.
   * @param replacement The replacement input.
   * @param options The options input.
   * @returns The resulting value.
   */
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

  /**
   * Deletes the chars.
   *
   * @param text The text input.
   * @param source The source input.
   * @returns The resulting value.
   */
  private deleteChars(text: string, source: readonly string[]): string {
    let output: string = '';
    for (const char of this.text.codePoints(text)) {
      if (!source.includes(char)) {
        output += char;
      }
    }
    return output;
  }

  /**
   * Handles the translate chars operation.
   *
   * @param text The text input.
   * @param source The source input.
   * @param replacement The replacement input.
   * @param squeeze The squeeze input.
   * @returns The resulting value.
   */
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
