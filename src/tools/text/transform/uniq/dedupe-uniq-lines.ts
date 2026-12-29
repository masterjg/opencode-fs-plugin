import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SEVEN } from '@/core/support/numbers/digits/seven.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

import type { Input as UniqInput } from './input.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const FIELD_SEPARATOR: RegExp = /\s+/u;

/** Mutable row state while deduplicating adjacent uniq lines. */
interface UniqLineState {
  count: number;
  first: string;
  readonly input: Ro<UniqInput>;
  previous?: string;
}

/** Collects adjacent duplicate lines with uniq option semantics. */
export class DedupeUniqLines {
  private readonly fieldSeparator: RegExp = FIELD_SEPARATOR;

  private readonly one: number = ONE;

  private readonly seven: number = SEVEN;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

  /** Deduplicates and formats rows from a decoded line stream. */
  public async dedupe(
    input: Ro<UniqInput>,
    stream: Ro<AsyncIterable<TextLine>>,
  ): Promise<string[]> {
    const output: string[] = [];
    const state: UniqLineState = {
      count: this.zero,
      first: '',
      input,
    };
    for await (const line of stream) {
      const comparable: string = this.compareKey(line.text, input);
      if (comparable === state.previous) {
        state.count += this.one;
      } else {
        const previousRow: string | undefined = this.formattedRow(state);
        if (typeof previousRow !== 'undefined') {
          output.push(previousRow);
        }
        state.previous = comparable;
        state.count = this.one;
        state.first = line.text;
      }
    }
    const finalRow: string | undefined = this.formattedRow(state);
    if (typeof finalRow !== 'undefined') {
      output.push(finalRow);
    }
    return output;
  }

  private compareKey(value: string, input: Ro<UniqInput>): string {
    let text: string = value;
    if (typeof input.skipFields !== 'undefined' && input.skipFields > this.zero) {
      text = text.split(this.fieldSeparator).slice(input.skipFields)
        .join(' ');
    }
    if (typeof input.skipChars !== 'undefined' && input.skipChars > this.zero) {
      text = text.slice(input.skipChars);
    }
    return input.ignoreCase ?? false ? text.toLowerCase() : text;
  }

  private formattedRow(state: Ro<UniqLineState>): string | undefined {
    if (typeof state.previous === 'undefined') {
      return NO_VALUE;
    }
    if (this.suppressed(state)) {
      return NO_VALUE;
    }
    const prefix: string = state.input.count ?? false
      ? `${String(state.count).padStart(this.seven)} `
      : '';
    return `${prefix}${state.first}`;
  }

  private suppressed(state: Ro<UniqLineState>): boolean {
    if ((state.input.repeated ?? false) && state.count < this.two) {
      return true;
    }
    return (state.input.uniqueOnly ?? false) && state.count > this.one;
  }
}
