import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortComparing } from './sort-comparing.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const WHITESPACE_FIELDS: RegExp = /\s+/u;
const FIELD_JOINER = ' ';

/** Applies sort reverse, whole-line, and key extraction operations. */
export class SortComparator implements SortComparing {
  private readonly fieldJoiner: string = FIELD_JOINER;

  private readonly one: number = ONE;

  private readonly whitespaceFields: RegExp = WHITESPACE_FIELDS;

  private readonly zero: number = ZERO;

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

  /** Applies the sort reverse flag to a nonzero comparison result. */
  public applyReverse(result: number, input: Ro<SortInput>): number {
    return input.reverse ?? false ? this.zero - result : result;
  }

  /** Compares whole lines as the stable last-resort sort key. */
  public compareWholeLine(left: string, right: string, input: Ro<SortInput>): number {
    if (input.stable ?? false) {
      return this.zero;
    }
    const result: number = left.localeCompare(right);
    return result === this.zero ? this.zero : this.applyReverse(result, input);
  }

  /** Extracts the whole-line or single-field default sort key. */
  public key(value: string, input: Ro<SortInput>): string {
    let text: string = input.ignoreLeadingBlanks ?? false ? value.trimStart() : value;
    if (typeof input.field !== 'undefined') {
      text = this.splitFields(text, input.separator)[input.field - this.one] ?? '';
    }
    return text;
  }

  /** Extracts the text covered by one parsed key range. */
  public keyText(
    value: string,
    spec: Ro<SortKeySpec>,
    input: Ro<SortInput>,
  ): string {
    const fields: string[] = this.splitFields(value, input.separator);
    const endField: number = spec.endField ?? fields.length;
    const text: string = fields
      .slice(spec.startField - this.one, endField)
      .join(input.separator ?? this.fieldJoiner);
    return SortComparator.trimIgnoredBlanks(
      this.charRange(text, spec),
      spec,
      input,
    );
  }

  private charRange(text: string, spec: Ro<SortKeySpec>): string {
    let result: string = text;
    if (typeof spec.startChar !== 'undefined') {
      result = result.slice(Math.max(this.zero, spec.startChar - this.one));
    }
    if (typeof spec.endChar !== 'undefined') {
      result = result.slice(this.zero, Math.max(this.zero, spec.endChar));
    }
    return result;
  }

  private splitFields(value: string, separator: string | undefined): string[] {
    if (typeof separator === 'undefined') {
      return value.split(this.whitespaceFields);
    }
    return value.split(separator);
  }
}
