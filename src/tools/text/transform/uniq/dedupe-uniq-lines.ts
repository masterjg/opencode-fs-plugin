import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TextColumnWidths } from '@/tools/text/shared/text-column-widths.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import type { Input as UniqInput } from '@/tools/text/transform/uniq/input.js';

const FIELD_SEPARATOR: RegExp = /\s+/u;

const REPEATED_MINIMUM_COUNT = 2;

/**
 * Mutable row state while deduplicating adjacent uniq lines.
 */
interface UniqLineState {
  count: number;
  first: string;
  readonly input: Ro<UniqInput>;
  previous?: string;
}

/**
 * Collects adjacent duplicate lines with uniq option semantics.
 */
export class DedupeUniqLines {
  private readonly fieldSeparator: RegExp = FIELD_SEPARATOR;

  private readonly repeatedMinimumCount: number = REPEATED_MINIMUM_COUNT;

  /**
   * Deduplicates and formats rows from a decoded line stream.
   *
   * @param input The input argument.
   * @param stream The stream input.
   * @returns The resulting value.
   */
  public async dedupe(
    input: Ro<UniqInput>,
    stream: Ro<AsyncIterable<TextLine>>,
  ): Promise<string[]> {
    const output: string[] = [];
    const state: UniqLineState = {
      count: CollectionSizes.empty,
      first: '',
      input,
    };
    for await (const line of stream) {
      const comparable: string = this.compareKey(line.text, input);
      if (comparable === state.previous) {
        state.count += SequenceIndexes.next;
      } else {
        const previousRow: string | undefined = this.formattedRow(state);
        if (typeof previousRow !== 'undefined') {
          output.push(previousRow);
        }
        state.previous = comparable;
        state.count = CollectionSizes.single;
        state.first = line.text;
      }
    }
    const finalRow: string | undefined = this.formattedRow(state);
    if (typeof finalRow !== 'undefined') {
      output.push(finalRow);
    }
    return output;
  }

  /**
   * Compares the key.
   *
   * @param value The value input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private compareKey(value: string, input: Ro<UniqInput>): string {
    let text: string = value;
    if (typeof input.skipFields !== 'undefined' && input.skipFields > CollectionSizes.empty) {
      text = text.split(this.fieldSeparator).slice(input.skipFields)
        .join(' ');
    }
    if (typeof input.skipChars !== 'undefined' && input.skipChars > CollectionSizes.empty) {
      text = text.slice(input.skipChars);
    }
    return input.ignoreCase ?? false ? text.toLowerCase() : text;
  }

  /**
   * Handles the formatted row operation.
   *
   * @param state The state input.
   * @returns The resulting value.
   */
  private formattedRow(state: Ro<UniqLineState>): string | undefined {
    if (typeof state.previous === 'undefined') {
      return NO_VALUE;
    }
    if (this.suppressed(state)) {
      return NO_VALUE;
    }
    const prefix: string = state.input.count ?? false
      ? `${String(state.count).padStart(TextColumnWidths.countColumn)} `
      : '';
    return `${prefix}${state.first}`;
  }

  /**
   * Handles the suppressed operation.
   *
   * @param state The state input.
   * @returns The resulting value.
   */
  private suppressed(state: Ro<UniqLineState>): boolean {
    if ((state.input.repeated ?? false) && state.count < this.repeatedMinimumCount) {
      return true;
    }
    return (state.input.uniqueOnly ?? false) && state.count > CollectionSizes.single;
  }
}
