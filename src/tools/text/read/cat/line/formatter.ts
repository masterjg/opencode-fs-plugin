import type { Input as CatInput } from '@/tools/text/read/cat/input.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const CARET_OFFSET = 64;

const DELETE_CODE = 127;

const FIRST_EXTENDED_CONTROL = 11;

const LAST_CONTROL = 31;

const LAST_EARLY_CONTROL = 8;

const QUESTION_MARK_CODE = 63;

/**
 * Applies cat line decorations for tabs, non-printing characters, and line ends.
 */
export class Formatter {
  private readonly caretOffset: number = CARET_OFFSET;

  private readonly deleteCode: number = DELETE_CODE;

  private readonly firstControl: number = FIRST_EXTENDED_CONTROL;

  private readonly lastControl: number = LAST_CONTROL;

  private readonly nonBlankThreshold: number = CollectionSizes.empty;

  private readonly questionMark: number = QUESTION_MARK_CODE;

  /**
   * Formats the configured value.
   *
   * @param text The text input.
   * @param newline The newline input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public format(text: string, newline: boolean, input: Ro<CatInput>): string {
    const result: string = this.decorate(text, input);
    if (newline && (input.showEnds ?? false)) {
      return `${result}$`;
    }
    return result;
  }

  /**
   * Handles the should number operation.
   *
   * @param text The text input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public shouldNumber(text: string, input: Ro<CatInput>): boolean {
    const number: boolean = input.number ?? false;
    const nonBlank: boolean = input.numberNonBlank ?? false;
    if (!number && !nonBlank) {
      return false;
    }
    return !nonBlank || text.length > this.nonBlankThreshold;
  }

  /**
   * Handles the decorate operation.
   *
   * @param text The text input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private decorate(text: string, input: Ro<CatInput>): string {
    let result: string = text;
    if (input.showTabs ?? false) {
      result = result.replaceAll('\t', '^I');
    }
    if (input.showNonPrinting ?? false) {
      result = this.visible(result);
    }
    return result;
  }

  /**
   * Checks the non printing condition.
   *
   * @param code The code input.
   * @returns The resulting value.
   */
  private isNonPrinting(code: number): boolean {
    const inRange: boolean = code >= this.firstControl && code <= this.lastControl;
    return code <= LAST_EARLY_CONTROL || inRange || code === this.deleteCode;
  }

  /**
   * Handles the visible operation.
   *
   * @param text The text input.
   * @returns The resulting value.
   */
  private visible(text: string): string {
    let result: string = '';
    for (let index: number = SequenceIndexes.first; index < text.length; index += SequenceIndexes.next) {
      const code: number = text.charCodeAt(index);
      if (!this.isNonPrinting(code)) {
        result += text.charAt(index);
        continue;
      }
      const shown: number = code === this.deleteCode ? this.questionMark : code + this.caretOffset;
      result += `^${String.fromCharCode(shown)}`;
    }
    return result;
  }
}
