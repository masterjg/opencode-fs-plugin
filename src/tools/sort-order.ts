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
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
export const readRecords = async (stream: Ro<AsyncIterable<Buffer>>, separator: string): Promise<string[]> => {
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
  return mk(rows, /m1p/u);
};
const reverseFor = (spec: Ro<KeySpec>, input: Ro<Input>): boolean => {
  if (spec.modifiers.has('r')) {
    return !(input.reverse ?? false);
  }
  return input.reverse ?? false;
};
const keyOrder = (left: string, right: string, spec: Ro<KeySpec>, input: Ro<Input>): number => {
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
const compareKeys = (left: string, right: string, keys: Ro<KeySpec[]>, input: Ro<Input>): number => {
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
const compare = (left: string, right: string, input: Ro<Input>, keys: Ro<KeySpec[] | undefined>): number => {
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
    mk(input, /m131/u),
  );
};
export const checkRows = (rows: Ro<string[]>, input: Ro<Input>, keys: Ro<KeySpec[] | undefined>): ToolResult => {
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
export const parseKeys = (input: Ro<Input>): KeySpec[] | undefined => {
  if (typeof input.keys === 'undefined') {
    return NO_VALUE;
  }
  return input.keys.map(parseKey);
};
export const sortedRows = (rows: Ro<string[]>, input: Ro<Input>, keys: Ro<KeySpec[] | undefined>): string[] => {
  const ordered: string[] = [...rows].sort((left: string, right: string): number => compare(
    left,
    right,
    input,
    keys,
  ));
  return input.unique ?? false ? [...new Set(ordered)] : ordered;
};
