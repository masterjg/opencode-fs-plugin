import type { CatInput } from './cat-input.js';
import type { CatLineFormatting } from './cat-line-formatting.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const CARET_OFFSET = 64;
const DELETE_CODE = 127;
const FIRST_EXTENDED_CONTROL = 11;
const LAST_CONTROL = 31;
const QUESTION_MARK_CODE = 63;

/** Applies cat line decorations for tabs, non-printing characters, and line ends. */
export class CatLineFormatter implements CatLineFormatting {
  private readonly caretOffset: number = CARET_OFFSET;

  private readonly deleteCode: number = DELETE_CODE;

  private readonly eight: number = EIGHT;

  private readonly firstControl: number = FIRST_EXTENDED_CONTROL;

  private readonly lastControl: number = LAST_CONTROL;

  private readonly one: number = ONE;

  private readonly questionMark: number = QUESTION_MARK_CODE;

  private readonly zero: number = ZERO;

  public format(text: string, newline: boolean, input: Ro<CatInput>): string {
    const result: string = this.decorate(text, input);
    if (newline && (input.showEnds ?? false)) {
      return `${result}$`;
    }
    return result;
  }

  public shouldNumber(text: string, input: Ro<CatInput>): boolean {
    const number: boolean = input.number ?? false;
    const nonBlank: boolean = input.numberNonBlank ?? false;
    if (!number && !nonBlank) {
      return false;
    }
    return !nonBlank || text.length > this.zero;
  }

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

  private isNonPrinting(code: number): boolean {
    const inRange: boolean = code >= this.firstControl && code <= this.lastControl;
    return code <= this.eight || inRange || code === this.deleteCode;
  }

  private visible(text: string): string {
    let result: string = '';
    for (let index: number = this.zero; index < text.length; index += this.one) {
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
