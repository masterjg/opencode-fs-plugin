import type { Column as CommColumn } from '@/tools/text/compare/comm/column.js';
import type { Options as CommOptions } from '@/tools/text/compare/comm/options.js';
import type { Rows as CommRows } from '@/tools/text/compare/comm/rows.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const COMMON_COLUMN: CommColumn = 3;

const DEFAULT_DELIMITER = '\t';

const LEFT_ONLY_COLUMN: CommColumn = 1;

const RIGHT_ONLY_COLUMN: CommColumn = 2;

interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}

/** Compares two sorted rows and renders suppressed comm columns. */
export class CompareCommLines {
  private readonly defaultDelimiter: string = DEFAULT_DELIMITER;

  private static columnSuppressed(options: Ro<CommOptions>, column: CommColumn): boolean {
    if (column === LEFT_ONLY_COLUMN) {
      return options.suppress1 ?? false;
    }
    return column === RIGHT_ONLY_COLUMN ? options.suppress2 ?? false : options.suppress3 ?? false;
  }

  private static stepsFor(column: CommColumn): [number, number] {
    if (column === LEFT_ONLY_COLUMN) {
      return [SequenceIndexes.next, SequenceIndexes.first];
    }
    if (column === RIGHT_ONLY_COLUMN) {
      return [SequenceIndexes.first, SequenceIndexes.next];
    }
    return [SequenceIndexes.next, SequenceIndexes.next];
  }

  /** Merges rows and their column prefixes into output lines. */
  public merge(rows: Ro<CommRows>, options: Ro<CommOptions>): string[] {
    const output: string[] = [];
    let leftIndex: number = SequenceIndexes.first;
    let rightIndex: number = SequenceIndexes.first;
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
    if (column === LEFT_ONLY_COLUMN) {
      return '';
    }
    return column === RIGHT_ONLY_COLUMN
      ? this.rowPrefix(options, LEFT_ONLY_COLUMN)
      : this.rowPrefix(options, RIGHT_ONLY_COLUMN);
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
        LEFT_ONLY_COLUMN,
        options,
      );
    }
    if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
      return this.makeStep(
        rightValue,
        RIGHT_ONLY_COLUMN,
        options,
      );
    }
    return this.makeStep(
      String(leftValue),
      COMMON_COLUMN,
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
    if (columns === LEFT_ONLY_COLUMN) {
      return first;
    }
    return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
  }
}
