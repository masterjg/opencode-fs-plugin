import type { Buf, Ro } from './readonly.js';
import { groupText, matchGroups } from './regex-groups.js';
import {
  KIBIBYTE,
  NEGATIVE_ONE,
  ONE,
  TEN,
  type TWO,
  ZERO,
} from './numbers.js';
import { FsError } from './errors.js';
import { isTruthy } from './truthy.js';
import type { ToolResult } from './types.js';

export interface RenderedResult {
  content: string;
  metadata: Record<string, unknown>;
}
const BINARY_PROBE: number = 8192;
export const isBinary = function isBinary(buffer: Buf): boolean {
  const length: number = Math.min(buffer.length, BINARY_PROBE);
  for (let index: number = 0; index < length; index += ONE) {
    if (buffer[index] === ZERO) {
      return true;
    }
  }
  return false;
};
const appendStderr = function appendStderr(content: string, stderr: string | undefined): string {
  if (typeof stderr === 'undefined' || !isTruthy(stderr)) {
    return content;
  }
  const separator: string = content.endsWith('\n') ? '' : '\n';
  return `${content}${separator}[stderr]\n${stderr}`;
};
export const renderResult = function renderResult(result: Ro<ToolResult>): RenderedResult {
  const exitCode: typeof ZERO | typeof ONE | typeof TWO = result.exitCode ?? ZERO;
  const metadata: Record<string, unknown> = {
    ...result.metadata,
    exitCode,
    ok: exitCode === ZERO,
  };
  if (isTruthy(result.stderr)) {
    metadata.stderr = result.stderr;
  }
  if (result.stdout.length === ZERO) {
    return { content: '', metadata };
  }
  metadata.bytes = result.stdout.length;
  if (isBinary(result.stdout)) {
    metadata.encoding = 'base64';
    return { content: result.stdout.toString('base64'), metadata };
  }
  return { content: appendStderr(result.stdout.toString('utf8'), result.stderr), metadata };
};
export const renderError = function renderError(error: Ro<FsError>, blocked: boolean): RenderedResult {
  return {
    content: `${blocked ? 'BLOCKED' : 'ERROR'}: ${error.message}`,
    metadata: { ...{ blocked, code: error.code }, ...{ exitCode: ONE, ok: false } },
  };
};
export const humanSize = function humanSize(bytes: number): string {
  const units: string[] = [
    'B',
    'K',
    'M',
    'G',
    'T',
    'P',
    'E',
  ];
  let value: number = Math.abs(bytes);
  let unit: number = 0;
  while (value >= KIBIBYTE && unit < units.length - ONE) {
    value /= KIBIBYTE;
    unit += ONE;
  }
  const sign: '' | '-' = bytes < ZERO ? '-' : '';
  if (unit === ZERO) {
    return `${sign}${String(Math.trunc(value))}`;
  }
  return `${sign}${String(value < TEN ? value.toFixed(ONE) : Math.trunc(value))}${String(units[unit])}`;
};

/** Decodes one backslash escape character. */
export const decodeCharEscape = function decodeCharEscape(escaped: string): string {
  if (escaped === 'n') {
    return '\n';
  }
  if (escaped === 't') {
    return '\t';
  }
  if (escaped === '\\') {
    return '\\';
  }
  return `\\${escaped}`;
};
export const codePoints = function codePoints(text: string): string[] {
  const chars: string[] = [];
  for (let index: number = 0; index < text.length;) {
    const char: string = String.fromCodePoint(Number(text.codePointAt(index)));
    chars.push(char);
    index += char.length;
  }
  return chars;
};
export const codePointLength = function codePointLength(text: string): number {
  return Array.from(text).length;
};
const sizeMultiplier = function sizeMultiplier(suffix: string): number {
  const exponent: number = suffix === '' ? ZERO : 'KMGTPE'.indexOf(suffix) + ONE;
  return exponent === ZERO ? ONE : KIBIBYTE ** exponent;
};

/** Matches a size expression and returns its named capture groups. */
export const parseSizeMatch = function parseSizeMatch(value: string, pattern: Ro<RegExp>): Record<string, string> {
  const match: RegExpExecArray | null = pattern.exec(value);
  if (match === null) {
    throw new FsError(`Invalid size: ${value}`, 'invalid');
  }
  return matchGroups(match);
};
export const parseSize = function parseSize(value: string): number {
  if (value.length === ZERO) {
    throw new FsError('size is empty.', 'invalid');
  }
  const groups: Record<string, string> = parseSizeMatch(
    value.trim(),
    /^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu,
  );
  const sign: typeof ONE | typeof NEGATIVE_ONE = groups.sign === '-' ? NEGATIVE_ONE : ONE;
  const number: number = Number(groups.number);
  const multiplier: number = sizeMultiplier(groupText(
    groups,
    'suffix',
    '',
  ).toUpperCase());
  return sign * Math.round(number * multiplier);
};
export const splitLines = function splitLines(input: string): string[] {
  if (input.length === ZERO) {
    return [];
  }
  const lines: string[] = input.split('\n');
  if (lines.length > ZERO && lines.at(NEGATIVE_ONE) === '') {
    lines.pop();
  }
  return lines;
};
