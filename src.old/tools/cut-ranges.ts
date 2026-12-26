import { ONE, ZERO } from '../core/numbers.js';
import { codePoints } from '../core/format.js';
import { FsError } from '../core/errors.js';
import { matchGroups } from '../core/regex-groups.js';

export const unitsOf = (text: string, mode: 'fields' | 'chars' | 'bytes'): string[] => {
  if (mode === 'chars') {
    return codePoints(text);
  }
  return [...Buffer.from(text, 'utf8')].map((byte: number): string => String.fromCharCode(byte));
};
const rangeEnd = (start: number, endText: string | undefined): number => {
  if (typeof endText === 'undefined') {
    return start;
  }
  if (endText === '') {
    return Number.POSITIVE_INFINITY;
  }
  return Number(endText);
};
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
