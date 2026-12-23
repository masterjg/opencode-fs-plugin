import { ONE, ZERO } from '../core/numbers.js';
import { codePoints } from '../core/format.js';
import { FsError } from '../core/errors.js';
import { matchGroups } from '../core/regex-groups.js';

/**
 * Splits a line into character or byte units.
 *
 * @param text - Input line text.
 * @param mode - Character or byte mode.
 * @returns The selectable units.
 */
export const unitsOf = (text: string, mode: 'fields' | 'chars' | 'bytes'): string[] => {
  if (mode === 'chars') {
    return codePoints(text);
  }
  return [...Buffer.from(text, 'utf8')].map((byte: number): string => String.fromCharCode(byte));
};

/**
 * Resolves the inclusive end of one range.
 *
 * @param start - One-based range start.
 * @param endText - End text when present.
 * @returns The inclusive end, or infinity for an open range.
 */
const rangeEnd = (start: number, endText: string | undefined): number => {
  if (typeof endText === 'undefined') {
    return start;
  }
  if (endText === '') {
    return Number.POSITIVE_INFINITY;
  }
  return Number(endText);
};

/**
 * Parses one cut-style field or character range part.
 *
 * @param part - One range part.
 * @param value - Range expression.
 * @returns Inclusive one-based range.
 */
const parseRangePart = (part: string, value: string): { end: number; start: number } => {
  const match: RegExpExecArray | null = (/^(?<start>\d+)(?:-(?<end>\d*))?$/u).exec(part);
  if (match === null) {
    throw new FsError(`Invalid field list: ${value}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  const start: number = Number(groups.start);
  const end: number = rangeEnd(start, groups.end);
  if (start < ONE || end < start) {
    throw new FsError(`Invalid field range: ${part}`, 'invalid');
  }
  return { end, start };
};

/**
 * Parses cut range expressions.
 *
 * @param value - Range expression.
 * @returns Inclusive one-based ranges.
 */
export const parseRanges = (value: string): { end: number; start: number }[] => {
  const ranges: { end: number; start: number }[] = [];
  for (const part of value.split(',')) {
    if (part.length === ZERO) {
      continue;
    }
    ranges.push(parseRangePart(part, value));
  }
  if (ranges.length === ZERO) {
    throw new FsError(`Invalid field list: ${value}`, 'invalid');
  }
  return ranges;
};
