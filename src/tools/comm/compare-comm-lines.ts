import type { CommColumn } from './comm-column.js';
import type { CommLineMerger } from './comm-line-merger.js';
import type { CommOptions } from './comm-options.js';
import type { CommRows } from './comm-rows.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_DELIMITER = '\t';

interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}

/** Compares two sorted rows and renders suppressed comm columns. */
export class CompareCommLines implements CommLineMerger {
  private readonly defaultDelimiter: string = DEFAULT_DELIMITER;

  private static columnSuppressed(options: Ro<CommOptions>, column: CommColumn): boolean {
    if (column === ONE) {
      return options.suppress1 ?? false;
    }
    return column === TWO ? options.suppress2 ?? false : options.suppress3 ?? false;
  }

  private static stepsFor(column: CommColumn): [number, number] {
    if (column === ONE) {
      return [ONE, ZERO];
    }
    if (column === TWO) {
      return [ZERO, ONE];
    }
    return [ONE, ONE];
  }

  /** Merges rows and their column prefixes into output lines. */
  public merge(rows: Ro<CommRows>, options: Ro<CommOptions>): string[] {
    const output: string[] = [];
    let leftIndex: number = ZERO;
    let rightIndex: number = ZERO;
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
    if (column === ONE) {
      return '';
    }
    return column === TWO ? this.rowPrefix(options, ONE) : this.rowPrefix(options, TWO);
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
        ONE,
        options,
      );
    }
    if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
      return this.makeStep(
        rightValue,
        TWO,
        options,
      );
    }
    return this.makeStep(
      String(leftValue),
      THREE,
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
    if (columns === ONE) {
      return first;
    }
    return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
  }
}
