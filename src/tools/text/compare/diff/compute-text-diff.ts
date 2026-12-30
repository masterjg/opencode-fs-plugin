import { type CreatePatchOptionsNonabortable, createTwoFilesPatch } from 'diff';
import type { Buf } from '@/core/readonly/buf.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import type { PatchRequest as DiffPatchRequest } from '@/tools/text/compare/diff/patch-request.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const EMPTY_LABEL = '';

const HORIZONTAL_WHITESPACE: RegExp = /[^\S\n]+/gu;

const LINE_WHITESPACE: RegExp = /\s+/gu;

const NEWLINE = '\n';

const NUL_BYTE = 0;

type LineComparator = (left: string, right: string) => boolean;
type ExtendedPatchOptions = CreatePatchOptionsNonabortable & {
  readonly comparator: LineComparator;
};

/**
 * Detects binary data, normalizes text, and creates unified patches.
 */
export class ComputeTextDiff {
  private readonly emptyLabel: string = EMPTY_LABEL;

  private readonly horizontalWhitespace: RegExp = HORIZONTAL_WHITESPACE;

  private readonly lineWhitespace: RegExp = LINE_WHITESPACE;

  private readonly newline: string = NEWLINE;

  private readonly nulByte: number = NUL_BYTE;

  /**
   * Reports whether either body contains a NUL byte.
   *
   * @param leftBody The left body input.
   * @param rightBody The right body input.
   * @returns The resulting value.
   */
  public looksBinary(leftBody: Buf, rightBody: Buf): boolean {
    return leftBody.includes(this.nulByte) || rightBody.includes(this.nulByte);
  }

  /**
   * Normalizes text for whitespace and case insensitive comparisons.
   *
   * @param text The text input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public normalize(text: string, input: Ro<DiffInput>): string {
    const cased: string = input.ignoreCase ?? false ? text.toLowerCase() : text;
    return input.ignoreWhitespace ?? false
      ? cased.replaceAll(this.horizontalWhitespace, '')
      : cased;
  }

  /**
   * Creates a unified patch between two text bodies.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public patch(request: Ro<DiffPatchRequest>): string {
    return createTwoFilesPatch(
      request.left,
      request.right,
      request.oldText,
      request.newText,
      this.emptyLabel,
      this.emptyLabel,
      this.patchOptions(request.unified, request.input),
    );
  }

  /**
   * Canonicalizes one diff line while preserving its newline marker.
   *
   * @param line The line input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private canonicalLine(line: string, input: Ro<DiffInput>): string {
    const hasNewline: boolean = line.endsWith(this.newline);
    let content: string = hasNewline ? line.slice(SequenceIndexes.first, -this.newline.length) : line;
    if (input.ignoreWhitespace ?? false) {
      content = content.replaceAll(this.lineWhitespace, '');
    }
    if (input.ignoreCase ?? false) {
      content = content.toLowerCase();
    }
    return hasNewline ? `${content}${this.newline}` : content;
  }

  /**
   * Builds a line comparator for active comparison options.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private comparator(input?: Ro<DiffInput>): LineComparator | undefined {
    if (typeof input === 'undefined') {
      return NO_VALUE;
    }
    if (!(input.ignoreWhitespace ?? false) && !(input.ignoreCase ?? false)) {
      return NO_VALUE;
    }
    return (left: string, right: string): boolean => this.equalLines(
      left,
      right,
      input,
    );
  }

  /**
   * Compares two line tokens using the active normalization options.
   *
   * @param left The left input.
   * @param right The right input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private equalLines(left: string, right: string, input: Ro<DiffInput>): boolean {
    return this.canonicalLine(left, input) === this.canonicalLine(right, input);
  }

  /**
   * Builds patch options with an optional line comparator.
   *
   * @param unified The unified input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private patchOptions(unified: number, input?: Ro<DiffInput>): CreatePatchOptionsNonabortable {
    const base: CreatePatchOptionsNonabortable = { context: unified };
    const comparator: LineComparator | undefined = this.comparator(input);
    if (typeof comparator === 'undefined') {
      return base;
    }
    const extended: ExtendedPatchOptions = {
      ...base,
      comparator,
    };
    return extended;
  }
}
