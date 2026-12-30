import type { Column as CommColumn } from '@/tools/text/compare/comm/column.js';
import { CommColumns } from '@/tools/text/compare/comm/comm-columns.js';
import type { Options as CommOptions } from '@/tools/text/compare/comm/options.js';
import type { Rows as CommRows } from '@/tools/text/compare/comm/rows.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const DEFAULT_DELIMITER = '\t';

interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}

/**
 * Compares two sorted rows and renders suppressed comm columns.
 */
export class CompareCommLines {
  private readonly defaultDelimiter: string = DEFAULT_DELIMITER;

  /**
   * Handles the column suppressed operation.
   *
   * @param options The options input.
   * @param column The column input.
   * @returns The resulting value.
   */
  private static columnSuppressed(options: Ro<CommOptions>, column: CommColumn): boolean {
    if (column === CommColumns.leftOnly) {
      return options.suppress1 ?? false;
    }
    return column === CommColumns.rightOnly ? options.suppress2 ?? false : options.suppress3 ?? false;
  }

  /**
   * Handles the steps for operation.
   *
   * @param column The column input.
   * @returns The resulting value.
   */
  private static stepsFor(column: CommColumn): [number, number] {
    if (column === CommColumns.leftOnly) {
      return [SequenceIndexes.next, SequenceIndexes.first];
    }
    if (column === CommColumns.rightOnly) {
      return [SequenceIndexes.first, SequenceIndexes.next];
    }
    return [SequenceIndexes.next, SequenceIndexes.next];
  }

  /**
   * Merges rows and their column prefixes into output lines.
   *
   * @param rows The rows input.
   * @param options The options input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the column lines operation.
   *
   * @param value The value input.
   * @param options The options input.
   * @param column The column input.
   * @returns The resulting value.
   */
  private columnLines(value: string, options: Ro<CommOptions>, column: CommColumn): string[] {
    const line: string | undefined = this.columnValue(
      value,
      options,
      column,
    );
    return typeof line === 'undefined' ? [] : [line];
  }

  /**
   * Handles the column prefix operation.
   *
   * @param options The options input.
   * @param column The column input.
   * @returns The resulting value.
   */
  private columnPrefix(options: Ro<CommOptions>, column: CommColumn): string {
    if (column === CommColumns.leftOnly) {
      return '';
    }
    return column === CommColumns.rightOnly
      ? this.rowPrefix(options, CommColumns.leftOnly)
      : this.rowPrefix(options, CommColumns.rightOnly);
  }

  /**
   * Handles the column value operation.
   *
   * @param value The value input.
   * @param options The options input.
   * @param column The column input.
   * @returns The resulting value.
   */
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

  /**
   * Compares the rows.
   *
   * @param leftValue The left value input.
   * @param rightValue The right value input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private compareRows(
    leftValue: string | undefined,
    rightValue: string | undefined,
    options: Ro<CommOptions>,
  ): CommStep {
    if (typeof leftValue !== 'undefined' && (typeof rightValue === 'undefined' || leftValue < rightValue)) {
      return this.makeStep(
        leftValue,
        CommColumns.leftOnly,
        options,
      );
    }
    if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
      return this.makeStep(
        rightValue,
        CommColumns.rightOnly,
        options,
      );
    }
    return this.makeStep(
      String(leftValue),
      CommColumns.common,
      options,
    );
  }

  /**
   * Creates the step.
   *
   * @param value The value input.
   * @param column The column input.
   * @param options The options input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the row prefix operation.
   *
   * @param options The options input.
   * @param columns The columns input.
   * @returns The resulting value.
   */
  private rowPrefix(options: Ro<CommOptions>, columns: CommColumn): string {
    const delimiter: string = options.outputDelimiter ?? this.defaultDelimiter;
    const first: string = options.suppress1 ?? false ? '' : delimiter;
    if (columns === CommColumns.leftOnly) {
      return first;
    }
    return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
  }
}
