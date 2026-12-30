import type { Ro } from '@/core/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

const EQUAL_ORDER = 0;

const FIELD_INDEX_OFFSET = 1;

const FIELD_JOINER = ' ';

const TEXT_START = 0;

const WHITESPACE_FIELDS: RegExp = /\s+/u;

/**
 * Applies sort reverse, whole-line, and key extraction operations.
 */
export class Comparator {
  private readonly equalOrder: number = EQUAL_ORDER;

  private readonly fieldJoiner: string = FIELD_JOINER;

  private readonly textStart: number = TEXT_START;

  private readonly whitespaceFields: RegExp = WHITESPACE_FIELDS;

  /**
   * Handles the trim ignored blanks operation.
   *
   * @param text The text input.
   * @param spec The spec input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static trimIgnoredBlanks(
    text: string,
    spec: Ro<SortKeySpec>,
    input: Ro<SortInput>,
  ): string {
    if (spec.modifiers.has('b') || (input.ignoreLeadingBlanks ?? false)) {
      return text.trimStart();
    }
    return text;
  }

  /**
   * Applies the sort reverse flag to a nonzero comparison result.
   *
   * @param result The result input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public applyReverse(result: number, input: Ro<SortInput>): number {
    return input.reverse ?? false ? this.equalOrder - result : result;
  }

  /**
   * Compares whole lines as the stable last-resort sort key.
   *
   * @param left The left input.
   * @param right The right input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public compareWholeLine(left: string, right: string, input: Ro<SortInput>): number {
    if (input.stable ?? false) {
      return EQUAL_ORDER;
    }
    const result: number = left.localeCompare(right);
    return result === EQUAL_ORDER ? EQUAL_ORDER : this.applyReverse(result, input);
  }

  /**
   * Extracts the whole-line or single-field default sort key.
   *
   * @param value The value input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public key(value: string, input: Ro<SortInput>): string {
    let text: string = input.ignoreLeadingBlanks ?? false ? value.trimStart() : value;
    if (typeof input.field !== 'undefined') {
      text = this.splitFields(text, input.separator)[input.field - FIELD_INDEX_OFFSET] ?? '';
    }
    return text;
  }

  /**
   * Extracts the text covered by one parsed key range.
   *
   * @param value The value input.
   * @param spec The spec input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public keyText(
    value: string,
    spec: Ro<SortKeySpec>,
    input: Ro<SortInput>,
  ): string {
    const fields: string[] = this.splitFields(value, input.separator);
    const endField: number = spec.endField ?? fields.length;
    const text: string = fields
      .slice(spec.startField - FIELD_INDEX_OFFSET, endField)
      .join(input.separator ?? this.fieldJoiner);
    return Comparator.trimIgnoredBlanks(
      this.charRange(text, spec),
      spec,
      input,
    );
  }

  /**
   * Handles the char range operation.
   *
   * @param text The text input.
   * @param spec The spec input.
   * @returns The resulting value.
   */
  private charRange(text: string, spec: Ro<SortKeySpec>): string {
    let result: string = text;
    if (typeof spec.startChar !== 'undefined') {
      result = result.slice(Math.max(this.textStart, spec.startChar - FIELD_INDEX_OFFSET));
    }
    if (typeof spec.endChar !== 'undefined') {
      result = result.slice(this.textStart, Math.max(this.textStart, spec.endChar));
    }
    return result;
  }

  /**
   * Handles the split fields operation.
   *
   * @param value The value input.
   * @param separator The separator input.
   * @returns The resulting value.
   */
  private splitFields(value: string, separator: string | undefined): string[] {
    if (typeof separator === 'undefined') {
      return value.split(this.whitespaceFields);
    }
    return value.split(separator);
  }
}
