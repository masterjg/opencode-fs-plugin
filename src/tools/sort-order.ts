import {
  applyReverse,
  compareValue,
  compareWholeLine,
  key,
  keyText,
  parseKey,
} from './sort-compare.js';
import type { Input, KeySpec } from './sort-schema.js';
import { ONE, ZERO } from '../core/numbers.js';
import { textResult, type ToolResult } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';

/**
 * Collects every record from the input stream.
 *
 * @param stream - Input byte stream. @param separator - Record separator. @returns Records in input order.
 */
export const readRecords = async (
  stream: DeepReadonly<AsyncIterable<Buffer>>,
  separator: string,
): Promise<string[]> => {
  const rows: string[] = [];
  let buffer: string = '';
  for await (const chunk of stream) {
    const parts: string[] = (buffer + chunk.toString('utf8')).split(separator);
    buffer = String(parts.pop());
    rows.push(...parts);
  }
  if (buffer.length > ZERO) {
    rows.push(buffer);
  }
  return rows;
};

/**
 * Compares all keys in order until one differs.
 *
 * @param a - Left record. @param b - Right record. @param keys - Parsed sort keys. @param input - Tool input.
 * @returns Sort order.
 */
const reverseFor = (spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): boolean => {
  if (spec.modifiers.has('r')) {
    return !(input.reverse ?? false);
  }
  return input.reverse ?? false;
};

const keyOrder = (left: string, right: string, spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): number => {
  const value: number = compareValue(
    keyText(
      left,
      spec,
      input,
    ),
    keyText(
      right,
      spec,
      input,
    ),
    input,
    spec,
  );
  if (value === ZERO) {
    return ZERO;
  }
  return reverseFor(spec, input) ? -value : value;
};

const compareKeys = (
  left: string,
  right: string,
  keys: DeepReadonly<KeySpec[]>,
  input: DeepReadonly<Input>,
): number => {
  for (const spec of keys) {
    const value: number = keyOrder(
      left,
      right,
      spec,
      input,
    );
    if (value !== ZERO) {
      return value;
    }
  }
  return ZERO;
};

/**
 * Compares two records using keys or the whole line.
 *
 * @param a - Left record. @param b - Right record. @param input - Tool input. @param keys - Parsed sort keys.
 * @returns Sort order.
 */
const compare = (
  left: string,
  right: string,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): number => {
  let primary: number;
  if (typeof keys === 'undefined' || keys.length === ZERO) {
    primary = compareValue(
      key(left, input),
      key(right, input),
      input,
    );
  } else {
    primary = compareKeys(
      left,
      right,
      keys,
      input,
    );
  }
  if (primary !== ZERO) {
    return typeof keys === 'undefined' || keys.length === ZERO ? applyReverse(primary, input) : primary;
  }
  return compareWholeLine(
    left,
    right,
    input,
  );
};

/**
 * Checks adjacent records and reports the first disorder.
 *
 * @param rows - Input records. @param input - Tool input. @param keys - Parsed sort keys. @returns The check result.
 */
export const checkRows = (
  rows: DeepReadonly<string[]>,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): ToolResult => {
  for (let index: number = 1; index < rows.length; index += ONE) {
    if (compare(
      String(rows[index - ONE]),
      String(rows[index]),
      input,
      keys,
    ) > ZERO) {
      return textResult(
        input.checkQuiet ?? false ? '' : `sort: disorder at line ${String(index + ONE)}\n`,
        { checked: false, line: index + ONE },
        ONE,
      );
    }
  }
  return textResult('', { checked: true });
};

/** Parses the requested key specs, or undefined when absent. @param input - Tool input. @returns Parsed keys. */
export const parseKeys = (input: DeepReadonly<Input>): KeySpec[] | undefined => {
  if (typeof input.keys === 'undefined') {
    return NO_VALUE;
  }
  return input.keys.map(parseKey);
};

export const sortedRows = (
  rows: DeepReadonly<string[]>,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): string[] => {
  const ordered: string[] = [...rows].sort((left: string, right: string): number => compare(
    left,
    right,
    input,
    keys,
  ));
  return input.unique ?? false ? [...new Set(ordered)] : ordered;
};
