import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { isRecord } from '../values.js';

type TableRow<T> = readonly [
  title: string,
  name: string,
  run: T,
];

const tableRows = function tableRows(data: unknown): readonly unknown[] {
  return Array.isArray(data) ? data : [];
};

const tupleRow = function tupleRow(row: unknown): readonly unknown[] {
  return Array.isArray(row) ? row : [];
};

const hookOf = function hookOf(value: unknown): unknown {
  return isRecord(value) ? value.$hook : null;
};

interface RowParts {
  readonly index: number;
  readonly name: string;
  readonly title: string;
}

const checkRowParts = function checkRowParts(
  title: unknown,
  name: unknown,
  index: unknown,
): RowParts {
  if (typeof title !== 'string' || typeof name !== 'string') {
    throw new TypeError('invalid table row');
  }
  if (typeof index === 'number') {
    return {
      index,
      name,
      title,
    };
  }
  throw new TypeError('invalid table row');
};

const buildRow = function buildRow<T>(row: unknown, hooks: readonly T[]): TableRow<T> {
  const item: readonly unknown[] = tupleRow(row);
  const parts: RowParts = checkRowParts(
    item[ZERO],
    item[ONE],
    hookOf(item[TWO]),
  );
  const run: T | undefined = hooks[parts.index];
  if (typeof run === 'undefined') {
    throw new TypeError('invalid table hook');
  }
  return [
    parts.title,
    parts.name,
    run,
  ];
};

/** Reads a table of plain fixture rows. */
export const tableRowsOf = function tableRowsOf(data: unknown): readonly unknown[] {
  return tableRows(data);
};

/** Builds titled hook rows from declarative fixture data. */
export const buildHookTriples = function buildHookTriples<T>(
  data: unknown,
  hooks: readonly T[],
): readonly TableRow<T>[] {
  return tableRows(data).map((row: unknown): TableRow<T> => buildRow(row, hooks));
};
