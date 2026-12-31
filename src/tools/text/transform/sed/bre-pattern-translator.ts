import { SequenceIndexes } from '@/core/sequence-indexes.js';

const BACKSLASH = '\\';

const BRE_SPECIAL: ReadonlySet<string> = new Set<string>([
  '(',
  ')',
  '{',
  '}',
  '|',
  '+',
  '?',
]);

/**
 * Translates POSIX basic regular expression syntax into JavaScript regex source.
 */
export class BrePatternTranslator {
  private readonly backslash: string = BACKSLASH;

  private readonly breSpecial: ReadonlySet<string> = BRE_SPECIAL;

  /**
   * Translates a BRE pattern into JavaScript regex source.
   *
   * @param pattern The pattern input.
   * @returns The resulting value.
   */
  public translate(pattern: string): string {
    let output: string = '';
    let inClass: boolean = false;
    for (let index: number = SequenceIndexes.first; index < pattern.length; index += SequenceIndexes.next) {
      const character: string = pattern.charAt(index);
      if (character === this.backslash) {
        index += SequenceIndexes.next;
        output += this.breEscape(pattern.charAt(index));
        continue;
      }
      if (character === '[') {
        inClass = true;
      }
      if (character === ']') {
        inClass = false;
      }
      output += this.breCharacter(character, inClass);
    }
    return output;
  }

  /**
   * Translates one BRE character outside or inside a class.
   *
   * @param character The character input.
   * @param inClass The in class input.
   * @returns The resulting value.
   */
  private breCharacter(character: string, inClass: boolean): string {
    if (inClass) {
      return character;
    }
    return this.breSpecial.has(character) ? `${this.backslash}${character}` : character;
  }

  /**
   * Translates one escaped BRE token.
   *
   * @param escaped The escaped input.
   * @returns The resulting value.
   */
  private breEscape(escaped: string): string {
    return this.breSpecial.has(escaped) ? escaped : `${this.backslash}${escaped}`;
  }
}
