import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';

interface CommOptions {
  readonly outputDelimiter?: string;
  readonly suppress1?: boolean;
  readonly suppress2?: boolean;
  readonly suppress3?: boolean;
}

interface CommStep {
  readonly leftStep: number;
  readonly lines: string[];
  readonly rightStep: number;
}

export interface CommRows {
  readonly left: string[];
  readonly right: string[];
}

/** @param options - @param columns - @returns */
const rowPrefix = (options: DeepReadonly<CommOptions>, columns: typeof ONE | typeof TWO): string => {
  const delimiter: string = options.outputDelimiter ?? '\t';
  const first: string = options.suppress1 ?? false ? '' : delimiter;
  if (columns === ONE) {
    return first;
  }
  return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
};

/**
 * Renders one comm column for a value.
 *
 * @param value - Line value.
 * @param options - comm options.
 * @param column - 1 for left-only, 2 for right-only, 3 for common.
 * @returns Rendered lines.
 */
const columnOneValue = (value: string, options: DeepReadonly<CommOptions>): string | undefined => {
  if (options.suppress1 ?? false) {
    return NO_VALUE;
  }
  return value;
};

const columnTwoValue = (value: string, options: DeepReadonly<CommOptions>): string | undefined => {
  if (options.suppress2 ?? false) {
    return NO_VALUE;
  }
  return `${rowPrefix(options, ONE)}${value}`;
};

const columnThreeValue = (value: string, options: DeepReadonly<CommOptions>): string | undefined => {
  if (options.suppress3 ?? false) {
    return NO_VALUE;
  }
  return `${rowPrefix(options, TWO)}${value}`;
};

const columnValue = (
  value: string,
  options: DeepReadonly<CommOptions>,
  column: typeof ONE | typeof TWO | typeof THREE,
): string | undefined => {
  if (column === ONE) {
    return columnOneValue(value, options);
  }
  if (column === TWO) {
    return columnTwoValue(value, options);
  }
  return columnThreeValue(value, options);
};

const columnLines = (
  value: string,
  options: DeepReadonly<CommOptions>,
  column: typeof ONE | typeof TWO | typeof THREE,
): string[] => {
  const line: string | undefined = columnValue(
    value,
    options,
    column,
  );
  return typeof line === 'undefined' ? [] : [line];
};

const stepsFor = (column: typeof ONE | typeof TWO | typeof THREE): [number, number] => {
  if (column === ONE) {
    return [ONE, ZERO];
  }
  if (column === TWO) {
    return [ZERO, ONE];
  }
  return [ONE, ONE];
};

const makeStep = (
  value: string,
  column: typeof ONE | typeof TWO | typeof THREE,
  options: DeepReadonly<CommOptions>,
): CommStep => {
  const [leftStep, rightStep] = stepsFor(column);
  return {
    leftStep,
    lines: columnLines(
      value,
      options,
      column,
    ),
    rightStep,
  };
};

/** @param leftValue - @param rightValue - @param options - @returns */
const compareRows = (
  leftValue: string | undefined,
  rightValue: string | undefined,
  options: DeepReadonly<CommOptions>,
): CommStep => {
  if (typeof leftValue !== 'undefined' && (typeof rightValue === 'undefined' || leftValue < rightValue)) {
    return makeStep(
      leftValue,
      ONE,
      options,
    );
  }
  if (typeof rightValue !== 'undefined' && (typeof leftValue === 'undefined' || rightValue < leftValue)) {
    return makeStep(
      rightValue,
      TWO,
      options,
    );
  }
  return makeStep(
    String(leftValue),
    THREE,
    options,
  );
};

/** @param rows - @param options - @returns */
export const mergeRows = (rows: DeepReadonly<CommRows>, options: DeepReadonly<CommOptions>): string[] => {
  const output: string[] = [];
  let leftIndex: number = 0;
  let rightIndex: number = 0;
  while (leftIndex < rows.left.length || rightIndex < rows.right.length) {
    const step: CommStep = compareRows(
      rows.left[leftIndex],
      rows.right[rightIndex],
      options,
    );
    output.push(...step.lines);
    leftIndex += step.leftStep;
    rightIndex += step.rightStep;
  }
  return output;
};
