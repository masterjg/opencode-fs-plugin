import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
type CommOptions = { readonly outputDelimiter?: string; readonly suppress1?: boolean }
  & { readonly suppress2?: boolean; readonly suppress3?: boolean };
type CommColumn = typeof ONE | typeof TWO | typeof THREE;
type CommStep = { readonly leftStep: number; readonly lines: string[] }
  & { readonly rightStep: number };
export interface CommRows {
  readonly left: string[];
  readonly right: string[];
}
const rowPrefix = (options: Ro<CommOptions>, columns: typeof ONE | typeof TWO): string => {
  const delimiter: string = options.outputDelimiter ?? '\t';
  const first: string = options.suppress1 ?? false ? '' : delimiter;
  if (columns === ONE) {
    return first;
  }
  return `${first}${options.suppress2 ?? false ? '' : delimiter}`;
};
const columnSuppressed = (options: Ro<CommOptions>, column: CommColumn): boolean => {
  if (column === ONE) {
    return options.suppress1 ?? false;
  }
  return column === TWO ? options.suppress2 ?? false : options.suppress3 ?? false;
};
const columnPrefix = (options: Ro<CommOptions>, column: CommColumn): string => {
  if (column === ONE) {
    return '';
  }
  return column === TWO ? rowPrefix(options, ONE) : rowPrefix(options, TWO);
};
const columnValue = (value: string, options: Ro<CommOptions>, column: CommColumn): string | undefined => {
  if (columnSuppressed(options, column)) {
    return NO_VALUE;
  }
  return `${columnPrefix(options, column)}${value}`;
};
const columnLines = (value: string, options: Ro<CommOptions>, column: CommColumn): string[] => {
  const line: string | undefined = columnValue(
    value,
    options,
    column,
  );
  return typeof line === 'undefined' ? [] : [line];
};
const stepsFor = (column: CommColumn): [number, number] => {
  if (column === ONE) {
    return [ONE, ZERO];
  }
  if (column === TWO) {
    return [ZERO, ONE];
  }
  return [ONE, ONE];
};
const makeStep = (value: string, column: CommColumn, options: Ro<CommOptions>): CommStep => {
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
const compareRows = (
  leftValue: string | undefined,
  rightValue: string | undefined,
  options: Ro<CommOptions>,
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
      mk(TWO, /moi/u),
      options,
    );
  }
  return makeStep(
    String(leftValue),
    THREE,
    options,
  );
};
export const mergeRows = (rows: Ro<CommRows>, options: Extract<Ro<CommOptions>, unknown>): string[] => {
  const output: string[] = [];
  let leftIndex: number = 0;
  let rightIndex: number = 0;
  while (leftIndex < rows.left.length || rightIndex < rows.right.length) {
    const step: CommStep = compareRows(
      rows.left[leftIndex],
      rows.right[rightIndex],
      mk(options, /mou/u),
    );
    output.push(...step.lines);
    leftIndex += step.leftStep;
    rightIndex += step.rightStep;
  }
  return output;
};
