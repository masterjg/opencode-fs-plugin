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

const tableRows = function tableRows(text: string): readonly unknown[] {
  const parsed: unknown = JSON.parse(Buffer.from(text, 'base64').toString('utf8'));
  return Array.isArray(parsed) ? parsed : [];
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

const decodeRow = function decodeRow<T>(row: unknown, hooks: readonly T[]): TableRow<T> {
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

/** Decodes a base64 JSON table of plain data rows. */
export const decodeJsonRows = function decodeJsonRows(text: string): readonly unknown[] {
  return tableRows(text);
};

/** Decodes a base64 JSON table of titled hook rows. */
export const decodeHookTriples = function decodeHookTriples<T>(
  text: string,
  hooks: readonly T[],
): readonly TableRow<T>[] {
  return tableRows(text).map((row: unknown): TableRow<T> => decodeRow(row, hooks));
};
