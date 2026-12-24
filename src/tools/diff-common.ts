import type { BigIntStats, Stats } from 'node:fs';
import type { Buf, Ro } from '../core/readonly.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { createTwoFilesPatch } from 'diff';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    brief: schemaOptional(schemaBoolean({ description: 'Only report whether files differ (`-q`).' })),
    exclude: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Exclude globs for directories.' }),
    ),
    ignoreCase: schemaOptional(schemaBoolean({ description: 'Ignore case (`-i`).' })),
    ignoreWhitespace: schemaOptional(schemaBoolean({ description: 'Ignore whitespace changes (`-w`).' })),
    left: schemaString({ minLength: ONE }),
    recursive: schemaOptional(schemaBoolean({ description: 'Compare directories recursively (`-r`).' })),
    right: schemaString({ minLength: ONE }),
    unified: schemaOptional(
      schemaInteger({ description: 'Context lines (`-U`). Default: 3.', minimum: ZERO }),
    ),
  },
  { additionalProperties: false },
);
export interface DiffCall {
  readonly ctx: RunContext;
  readonly input: Input;
}
export type DiffTargets = { left: ResolvedTarget; leftStats: Stats | BigIntStats }
  & { right: ResolvedTarget; rightStats: Stats | BigIntStats };
export type DiffItem =
  | { readonly kind: 'text'; readonly text: string }
  | {
    readonly kind: 'file';
    readonly left: string;
    readonly right: string;
  };
export interface DirPair {
  readonly left: string;
  readonly right: string;
}
export interface Step<T> {
  readonly call: DiffCall;
  readonly value: T;
}
export const result = function result(equal: boolean, message: string = ''): ToolResult {
  return textResult(
    message,
    { differences: !equal },
    equal ? ZERO : ONE,
  );
};
export const boundaryKind = function boundaryKind(stats: Ro<Stats | BigIntStats | undefined>): 'directory' | 'file' {
  return stats?.isDirectory() ?? false ? 'directory' : 'file';
};
export const looksBinary = function looksBinary(leftBody: Buf, rightBody: Buf): boolean {
  return leftBody.includes(ZERO) || rightBody.includes(ZERO);
};
export const readDiffInput = async function readDiffInput(full: string): Promise<Buffer> {
  return await fs.readFile(full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
};
export const normalizeText = function normalizeText(text: string, input: Ro<Input>): string {
  const cased: string = input.ignoreCase ?? false ? text.toLowerCase() : text;
  return input.ignoreWhitespace ?? false ? cased.replaceAll(/\s+/gu, '') : cased;
};
export const patchFor = function patchFor(
  left: Extract<string, string>,
  right: string,
  oldText: string,
  newText: string,
  unified: number,
): string {
  return createTwoFilesPatch(
    left,
    right,
    oldText,
    newText,
    '',
    '',
    { context: unified },
  );
};
