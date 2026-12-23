import { ENV_NAME, resolveCommandEnvVars } from './env.js';
import { invalidLine, parseValue } from './env-file-values.js';
import {
  NEGATIVE_ONE,
  ONE,
  SIX,
  ZERO,
} from './numbers.js';
import { NO_VALUE } from './absent.js';

/**
 * Removes an optional leading `export` keyword from a `.env` line.
 * @param body - Trimmed line body.
 * @param label - Configuration file description.
 * @param line - One-based line index for errors.
 * @returns The body without an `export` prefix.
 */
const stripExport = (body: string, label: string, line: number): string => {
  /*
   * Accept the common `export KEY=VALUE` form; it is still plain text, not a
   * shell command.
   */
  const hasExportPrefix: boolean = body.startsWith('export');
  const hasExportBoundary: boolean = body.length === SIX || (/\s/u).test(body.charAt(SIX));
  if (!hasExportPrefix || !hasExportBoundary) {
    return body;
  }
  const rest: string = body.slice(SIX).trimStart();
  if (rest.length === ZERO || rest.startsWith('#')) {
    throw invalidLine(
      label,
      line,
      'expected KEY=VALUE after export.',
    );
  }
  return rest;
};

/**
 * Splits and validates the name portion of a `KEY=VALUE` assignment.
 * @param body - Assignment text without any leading `export`.
 * @param label - Name of the configured source.
 * @param line - One-based line index for errors.
 * @returns The validated key and raw value text.
 */
const splitAssignment = (body: string, label: string, line: number): [string, string] => {
  const equals: number = body.indexOf('=');
  if (equals < ZERO) {
    throw invalidLine(
      label,
      line,
      'expected KEY=VALUE.',
    );
  }
  const name: string = body.slice(ZERO, equals).trim();
  if (!ENV_NAME.test(name)) {
    throw invalidLine(
      label,
      line,
      'invalid environment variable name.',
    );
  }
  return [name, body.slice(equals + ONE).trimStart()];
};

/**
 * Parses a `KEY=VALUE` assignment body.
 * @param body - Assignment text without any leading `export`.
 * @param label - Name of the configured source.
 * @param line - One-based line index for errors.
 * @returns The key/value pair.
 */
const parseAssignment = (body: string, label: string, line: number): [string, string] => {
  const [name, raw]: [string, string] = splitAssignment(
    body,
    label,
    line,
  );
  const value: string = parseValue(
    label,
    line,
    raw,
  );
  if (value.includes('\0')) {
    throw invalidLine(
      label,
      line,
      `${name} must not contain NUL bytes.`,
    );
  }
  return [name, value];
};

/**
 * Parse one `.env` line. Returns `undefined` for a blank or comment line.
 * Malformed input fails with a line number but never echoes the line, the key
 * when invalid, or the value: a configured file may hold credentials.
 * @param label - Label used by the shared env validator.
 * @param line - Physical line being parsed.
 * @param text - Untrimmed source line.
 * @returns The key/value pair, or undefined for a blank or comment line.
 */
const parseLine = (label: string, line: number, text: string): [string, string] | undefined => {
  const trimmed: string = text.trimStart();
  if (trimmed.length === ZERO || trimmed.startsWith('#')) {
    return NO_VALUE;
  }
  const body: string = stripExport(
    trimmed,
    label,
    line,
  );
  return parseAssignment(
    body,
    label,
    line,
  );
};

/**
 * Parse `.env` text into environment entries.
 * This is a data format, never a shell: there is no sourcing, command
 * substitution, or variable expansion. Later duplicate keys win within one
 * file. The shared environment validator applies the same name/value rules as
 * `commandEnvVars`, including refusing `PATH` and `TMPDIR`.
 * @param text - Whole `.env` file text.
 * @param label - Name of the file being parsed.
 * @returns The validated environment entries.
 */
export const parseEnvFile = (text: string, label: string): Record<string, string> => {
  const entries: Map<string, string> = new Map<string, string>();
  const indexed: Iterable<[number, string]> = text.split('\n').entries();
  for (const [index, raw] of indexed) {
    const line: string = raw.endsWith('\r') ? raw.slice(ZERO, NEGATIVE_ONE) : raw;
    const parsed: [string, string] | undefined = parseLine(
      label,
      index + ONE,
      line,
    );
    if (typeof parsed !== 'undefined') {
      entries.set(parsed[ZERO], parsed[ONE]);
    }
  }
  return resolveCommandEnvVars(Object.fromEntries(entries), label);
};
