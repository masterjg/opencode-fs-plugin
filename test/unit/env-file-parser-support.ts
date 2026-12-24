import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { parseEnvFile } from '../../src/core/env-file.js';
import type { Row } from './format-row-types.js';

/** A successful parse case: input text and its expected map. */
type OkCase = readonly [input: string, expected: DeepReadonly<Record<string, string>>];

/** A failing parse case: input text, message pattern, and optional hidden text. */
type BadCase = readonly [
  input: string,
  pattern: RegExp,
  hidden?: string,
];

/** Parser assertions for one test case. */
interface ParserExpectation {
  errors?: readonly DeepReadonly<BadCase>[];
  maps?: readonly DeepReadonly<OkCase>[];
}

const messageOf = function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error: unknown) {
    const failure: Error = errorOf(error);
    return failure.message;
  }
  const text: string = 'expected the action to throw';
  throw Error(text);
};

/** Asserts the parser results described by one table row. */
const expectParser = (expectation: DeepReadonly<ParserExpectation>): void => {
  for (const [input, expected] of expectation.maps ?? []) {
    expect(parseEnvFile(input, 'test.env')).toEqual(expected);
  }
  for (const [
    input,
    pattern,
    hidden,
  ] of expectation.errors ?? []) {
    const message: string = messageOf((): Record<string, string> => parseEnvFile(input, 'test.env'));
    expect(message).toMatch(pattern);
    if (hidden !== NO_VALUE) {
      expect(message).not.toContain(hidden);
    }
  }
};

/** Asserts that each line is rejected as an invalid name without echoing it. */
export const expectInvalidNames = (lines: readonly string[]): void => {
  for (const line of lines) {
    const message: string = messageOf((): Record<string, string> => parseEnvFile(line, 'test.env'));
    expect(message).toMatch(/line 1: invalid environment variable name\./u);
    expect(message).not.toContain('BAD');
    expect(message).not.toContain('1BAD');
  }
};

const parserRow = function parserRow(name: string, expectation: DeepReadonly<ParserExpectation>): Row {
  const run = (): void => expectParser(expectation);
  return [name, run];
};

/** Builds a parser test row that accepts each map case. */
export const parseOk = function parseOk(name: string, ...maps: readonly DeepReadonly<OkCase>[]): Row {
  return parserRow(name, { maps });
};

/** Builds a parser test row that rejects each error case. */
export const parseBad = (name: string, ...errors: readonly DeepReadonly<BadCase>[]): Row => {
  const expectation: ParserExpectation = { errors };
  return parserRow(name, expectation);
};

/** Builds a plain environment map from key-value pairs. */
export const envMap = (
  ...entries: readonly (readonly [string, string])[]
): Record<string, string> => Object.fromEntries(entries);

/** Builds an expected map from semicolon-separated KEY=VALUE text. */
export const envText = function envText(text: string): Record<string, string> {
  const pairs: [string, string][] = text.split(';').map((part: string): [string, string] => {
    const index: number = part.indexOf('=');
    return [part.slice(mv('magic0'), index), part.slice(index + mv('magic1'))];
  });
  return Object.fromEntries(pairs);
};
