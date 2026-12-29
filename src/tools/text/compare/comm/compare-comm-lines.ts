import type { Column as CommColumn } from './column.js';
import type { Options as CommOptions } from './options.js';
import type { Rows as CommRows } from './rows.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const DEFAULT_DELIMITER = '\t';

interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}

/** Compares two sorted rows and renders suppressed comm columns. */
export class CompareCommLines {
  private readonly defaultDelimiter: string = DEFAULT_DELIMITER;

  private static columnSuppressed(options: Ro<CommOptions>, column: CommColumn): boolean {
    if (column === Digits.one) {
      return options.suppress1 ?? false;
    }
    return column === Digits.two ? options.suppress2 ?? false : options.suppress3 ?? false;
  }

  private static stepsFor(column: CommColumn): [number, number] {
    if (column === Digits.one) {
      return [Digits.one, Digits.zero];
    }
    if (column === Digits.two) {
      return [Digits.zero, Digits.one];
    }
    return [Digits.one, Digits.one];
  }

  /** Merges rows and their column prefixes into output lines. */
  public merge(rows: Ro<CommRows>, options: Ro<CommOptions>): string[] {
    const output: string[] = [];
    let leftIndex: number = Digits.zero;
    let rightIndex: number = Digits.zero;
    while (leftIndex < rows.left.length || rightIndex < rows.right.length) {
      const step: CommStep = this.compareRows(
        rows.left[leftIndex],
        rows.right[rightIndex],
        options,
      );
      output.push(...step.lines);
      leftIndex += step.leftStep;
      rightIndex += step.rightStep;
    }
    return output;
  }

  private columnLines(value: string, options: Ro<CommOptions>, column: CommColumn): string[] {
    const line: string | undefined = this.columnValue(
      value,
      options,
      column,
    );
    return typeof line === 'undefined' ? [] : [line];
  }

  private columnPrefix(options: Ro<CommOptions>, column: CommColumn): string {
    if (column === Digits.one) {
      return '';
    }
    return column === Digits.two ? this.rowPrefix(options, Digits.one) : this.rowPrefix(options, Digits.two);
  }

  private columnValue(
    value: string,
    options: Ro<CommOptions>,
    column: CommColumn,
  ): string | undefined {
    if (CompareCommLines.columnSuppressed(options, column)) {
      return NO_VALUE;
    }
    return `${this.columnPrefix(options, column)}${value}`;
  }

  private compareRows(
    leftValue: string | undefined,
    rightValue: string | undefined,
    options: Ro<CommOptions>,
  ): CommStep {
    if (typeof leftValue !== 'undefined' && (typeof rightValue === 'undefined' || leftValue < rightValue)) {
      return this.makeStep(
        leftValue,
        Digits.one,
        options,
      );
    }
    if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
      return this.makeStep(
        rightValue,
        Digits.two,
        options,
      );
    }
    return this.makeStep(
      String(leftValue),
      Digits.three,
      options,
    );
  }

  private makeStep(value: string, column: CommColumn, options: Ro<CommOptions>): CommStep {
    const [leftStep, rightStep]: [number, number] = CompareCommLines.stepsFor(column);
    return {
      leftStep,
      lines: this.columnLines(
        value,
        options,
        column,
      ),
      rightStep,
    };
  }

  private rowPrefix(options: Ro<CommOptions>, columns: CommColumn): string {
    const delimiter: string = options.outputDelimiter ?? this.defaultDelimiter;
    const first: string = options.suppress1 ?? false ? '' : delimiter;
    if (columns === Digits.one) {
      return first;
    }
    return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
  }
}
