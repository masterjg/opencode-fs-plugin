import type { Buf } from '@/core/support/readonly/buf.js';
import { createTwoFilesPatch } from 'diff';
import type { DiffInput } from './diff-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextDiffer } from './text-differ.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const EMPTY_LABEL = '';
const WHITESPACE: RegExp = /\s+/gu;

/** Detects binary data, normalizes text, and creates unified patches. */
export class ComputeTextDiff implements TextDiffer {
  private readonly emptyLabel: string = EMPTY_LABEL;

  private readonly whitespace: RegExp = WHITESPACE;

  private readonly zero: number = ZERO;

  /** Reports whether either body contains a NUL byte. */
  public looksBinary(leftBody: Buf, rightBody: Buf): boolean {
    return leftBody.includes(this.zero) || rightBody.includes(this.zero);
  }

  /** Normalizes text for whitespace and case insensitive comparisons. */
  public normalize(text: string, input: Ro<DiffInput>): string {
    const cased: string = input.ignoreCase ?? false ? text.toLowerCase() : text;
    return input.ignoreWhitespace ?? false ? cased.replaceAll(this.whitespace, '') : cased;
  }

  /** Creates a unified patch between two text bodies. */
  public patch(
    left: string,
    right: string,
    oldText: string,
    newText: string,
    unified: number,
  ): string {
    return createTwoFilesPatch(
      left,
      right,
      oldText,
      newText,
      this.emptyLabel,
      this.emptyLabel,
      { context: unified },
    );
  }
}
