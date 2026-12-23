import { groupText, matchGroups } from './regex-groups.js';
import {
  KIBIBYTE,
  NEGATIVE_ONE,
  ONE,
  TEN,
  type TWO,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';
import { isTruthy } from './truthy.js';
import type { ToolResult } from './types.js';

export interface RenderedResult {
  content: string;
  metadata: Record<string, unknown>;
}

const BINARY_PROBE: number = 8192;

/**
 * Detects binary content in a buffer.
 *
 * @param buffer -
 * @returns
 */
export const isBinary = function isBinary(buffer: DeepReadonly<Buffer>): boolean {
  const length: number = Math.min(buffer.length, BINARY_PROBE);
  for (let index: number = 0; index < length; index += ONE) {
    if (buffer[index] === ZERO) {
      return true;
    }
  }
  return false;
};

/**
 * Renders a tool result as text content and metadata.
 *
 * @param result -
 * @returns
 */
const appendStderr = function appendStderr(content: string, stderr: string | undefined): string {
  if (typeof stderr === 'undefined' || !isTruthy(stderr)) {
    return content;
  }
  const separator: string = content.endsWith('\n') ? '' : '\n';
  return `${content}${separator}[stderr]\n${stderr}`;
};

export const renderResult = function renderResult(result: DeepReadonly<ToolResult>): RenderedResult {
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

/**
 * Renders an FsError in the tool response shape.
 *
 * @param error -
 * @param blocked -
 * @returns
 */
export const renderError = function renderError(error: DeepReadonly<FsError>, blocked: boolean): RenderedResult {
  return {
    content: `${blocked ? 'BLOCKED' : 'ERROR'}: ${error.message}`,
    metadata: {
      blocked,
      code: error.code,
      exitCode: ONE,
      ok: false,
    },
  };
};

/**
 * Formats a byte count with human-readable units.
 *
 * @param bytes -
 * @returns
 */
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

/**
 * Splits a string into Unicode code points.
 *
 * @param text -
 * @returns
 */
export const codePoints = function codePoints(text: string): string[] {
  const chars: string[] = [];
  for (let index: number = 0; index < text.length;) {
    const char: string = String.fromCodePoint(Number(text.codePointAt(index)));
    chars.push(char);
    index += char.length;
  }
  return chars;
};

/**
 * Counts the Unicode code points in a string.
 *
 * @param text -
 * @returns
 */
export const codePointLength = function codePointLength(text: string): number {
  return Array.from(text).length;
};

/**
 * Parses a size expression with an optional unit suffix.
 *
 * @param value -
 * @returns
 */
const sizeMultiplier = function sizeMultiplier(suffix: string): number {
  const exponent: number = suffix === '' ? ZERO : 'KMGTPE'.indexOf(suffix) + ONE;
  return exponent === ZERO ? ONE : KIBIBYTE ** exponent;
};

export const parseSize = function parseSize(value: string): number {
  if (value.length === ZERO) {
    throw new FsError('size is empty.', 'invalid');
  }
  const match: RegExpExecArray | null = (/^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu).exec(
    value.trim(),
  );
  if (match === null) {
    throw new FsError(`Invalid size: ${value}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  const sign: typeof ONE | typeof NEGATIVE_ONE = groups.sign === '-' ? NEGATIVE_ONE : ONE;
  const number: number = Number(groups.number);
  const multiplier: number = sizeMultiplier(groupText(
    groups,
    'suffix',
    '',
  ).toUpperCase());
  return sign * Math.round(number * multiplier);
};

/**
 * Splits text into lines without a trailing empty line.
 *
 * @param input -
 * @returns
 */
export const splitLines = function splitLines(input: string): string[] {
  if (input.length === ZERO) {
    return [];
  }
  const lines: string[] = input.split('\n');
  if (lines.at(NEGATIVE_ONE) === '') {
    lines.pop();
  }
  return lines;
};
