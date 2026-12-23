import type { BigIntStats, Stats } from 'node:fs';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { createTwoFilesPatch } from 'diff';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export type Input = Static<typeof inputSchema>;
export const inputSchema = typebox.object(
  {
    brief: typebox.optional(typebox.boolean({ description: 'Only report whether files differ (`-q`).' })),
    exclude: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), { description: 'Exclude globs for directories.' }),
    ),
    ignoreCase: typebox.optional(typebox.boolean({ description: 'Ignore case (`-i`).' })),
    ignoreWhitespace: typebox.optional(typebox.boolean({ description: 'Ignore whitespace changes (`-w`).' })),
    left: typebox.string({ minLength: ONE }),
    recursive: typebox.optional(typebox.boolean({ description: 'Compare directories recursively (`-r`).' })),
    right: typebox.string({ minLength: ONE }),
    unified: typebox.optional(typebox.integer({ description: 'Context lines (`-U`). Default: 3.', minimum: ZERO })),
  },
  { additionalProperties: false },
);
export const description: string = [
  'Compare files or directories with common `diff` semantics (`-u`, `-q`, `-r`, `-w`, `-i`, `-U`, `--exclude`).',
  'Differences return exit code 1.',
].join(' ');
export interface DiffCall {
  readonly ctx: RunContext;
  readonly input: Input;
}
export interface DiffTargets {
  left: ResolvedTarget;
  leftStats: Stats | BigIntStats;
  right: ResolvedTarget;
  rightStats: Stats | BigIntStats;
}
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

/**
 * Builds a comparison result for equal or differing operands.
 *
 * @param equal - Whether the operands compare equal.
 * @param message - Line to print when they differ.
 * @returns The comparison result.
 */
export const result = function result(equal: boolean, message: string = ''): ToolResult {
  return textResult(
    message,
    { differences: !equal },
    equal ? ZERO : ONE,
  );
};

/**
 * Chooses the permission boundary kind for one operand stat.
 *
 * @param stats - Operand stats, when available.
 * @returns `directory` for directories, otherwise `file`.
 */
export const boundaryKind = function boundaryKind(
  stats: DeepReadonly<Stats | BigIntStats | undefined>,
): 'directory' | 'file' {
  return stats?.isDirectory() ?? false ? 'directory' : 'file';
};

/**
 * Returns true when either compared body contains a NUL byte.
 *
 * @param leftBody - Left file bytes.
 * @param rightBody - Right file bytes.
 * @returns Whether the pair should be reported as binary.
 */
export const looksBinary = function looksBinary(
  leftBody: DeepReadonly<Buffer>,
  rightBody: DeepReadonly<Buffer>,
): boolean {
  return leftBody.includes(ZERO) || rightBody.includes(ZERO);
};

/**
 * Reads one side of a file comparison, mapping a read error to a filesystem
 * error with the usual `access` code.
 *
 * @param full - Absolute source path.
 * @returns The file bytes.
 */
export const readDiffInput = async function readDiffInput(full: string): Promise<Buffer> {
  return await fs.readFile(full).catch((error: unknown): never => {
    throw fromErrno(error);
  });
};

/**
 * Applies the case and whitespace comparison options to one text.
 *
 * @param text - Decoded file text.
 * @param input - Tool input.
 * @returns The normalized text.
 */
export const normalizeText = function normalizeText(text: string, input: DeepReadonly<Input>): string {
  const cased: string = input.ignoreCase ?? false ? text.toLowerCase() : text;
  return input.ignoreWhitespace ?? false ? cased.replaceAll(/\s+/gu, '') : cased;
};

/**
 * Builds a unified patch for two texts at the given context width.
 *
 * @param left - Left file name.
 * @param right - Right file name.
 * @param oldText - Left text.
 * @param newText - Right text.
 * @param unified - Context lines.
 * @returns The unified patch.
 */
export const patchFor = function patchFor(
  left: string,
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
