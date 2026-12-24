import { ENV_NAME, resolveCommandEnvVars } from './env.js';
import {
  invalidLine,
  type LineRef,
  parseValue,
} from './env-file-values.js';
import {
  NEGATIVE_ONE,
  ONE,
  SIX,
  ZERO,
} from './numbers.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';

const stripExport = (at: Ro<LineRef>, body: string): string => {
  const hasExportPrefix: boolean = body.startsWith('export');
  const hasExportBoundary: boolean = body.length === SIX || (/\s/u).test(body.charAt(SIX));
  if (!hasExportPrefix || !hasExportBoundary) {
    return body;
  }
  const rest: string = body.slice(SIX).trimStart();
  if (rest.length === ZERO || rest.startsWith('#')) {
    throw invalidLine(at, 'expected KEY=VALUE after export.');
  }
  return rest;
};
const splitAssignment = (at: Ro<LineRef>, body: string): [string, string] => {
  const equals: number = body.indexOf('=');
  if (equals < ZERO) {
    throw invalidLine(at, 'expected KEY=VALUE.');
  }
  const name: string = body.slice(ZERO, equals).trim();
  if (!ENV_NAME.test(name)) {
    throw invalidLine(at, 'invalid environment variable name.');
  }
  return [name, body.slice(equals + ONE).trimStart()];
};
const parseAssignment = (at: Ro<LineRef>, body: string): [string, string] => {
  const [name, raw]: [string, string] = splitAssignment(at, body);
  const value: string = parseValue(at, raw);
  if (value.includes('\0')) {
    throw invalidLine(at, `${name} must not contain NUL bytes.`);
  }
  return [name, value];
};
const parseLine = (at: Ro<LineRef>, text: string): [string, string] | undefined => {
  const trimmed: string = text.trimStart();
  if (trimmed.length === ZERO || trimmed.startsWith('#')) {
    return NO_VALUE;
  }
  return parseAssignment(at, stripExport(at, trimmed));
};
export const parseEnvFile = (text: string, label: string): Record<string, string> => {
  const entries: Map<string, string> = new Map<string, string>();
  const indexed: Iterable<[number, string]> = text.split('\n').entries();
  for (const [index, raw] of indexed) {
    const line: string = raw.endsWith('\r') ? raw.slice(ZERO, NEGATIVE_ONE) : raw;
    const at: LineRef = { label, line: index + ONE };
    const parsed: [string, string] | undefined = parseLine(at, line);
    if (typeof parsed !== 'undefined') {
      entries.set(parsed[ZERO], parsed[ONE]);
    }
  }
  return resolveCommandEnvVars(Object.fromEntries(entries), label);
};
