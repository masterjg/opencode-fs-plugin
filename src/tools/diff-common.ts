import type { BigIntStats, Stats } from 'node:fs';
import type { Buf, Ro } from '../core/readonly.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { createTwoFilesPatch } from 'diff';
import { decodeSchema } from '../core/json-schema.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type Input = InputSchemaInput;
type InputSchemaSpec = `
brief:b?
exclude:s[]?
ignoreCase:b?
ignoreWhitespace:b?
left:s
recursive:b?
right:s
unified:i?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJsZWZ0IiwicmlnaHQiXSwi
  cHJvcGVydGllcyI6eyJicmllZiI6eyJkZXNjcmlwdGlvbiI6Ik9ubHkgcmVwb3J0IHdoZXRoZXIgZmlsZXMgZGlmZmVyIChgLXFg
  KS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJleGNsdWRlIjp7ImRlc2NyaXB0aW9uIjoiRXhjbHVkZSBnbG9icyBmb3IgZGlyZWN0b3Jp
  ZXMuIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJpZ25vcmVDYXNlIjp7
  ImRlc2NyaXB0aW9uIjoiSWdub3JlIGNhc2UgKGAtaWApLiIsInR5cGUiOiJib29sZWFuIn0sImlnbm9yZVdoaXRlc3BhY2UiOnsi
  ZGVzY3JpcHRpb24iOiJJZ25vcmUgd2hpdGVzcGFjZSBjaGFuZ2VzIChgLXdgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJsZWZ0Ijp7
  Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9LCJyZWN1cnNpdmUiOnsiZGVzY3JpcHRpb24iOiJDb21wYXJlIGRpcmVjdG9y
  aWVzIHJlY3Vyc2l2ZWx5IChgLXJgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJyaWdodCI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJz
  dHJpbmcifSwidW5pZmllZCI6eyJkZXNjcmlwdGlvbiI6IkNvbnRleHQgbGluZXMgKGAtVWApLiBEZWZhdWx0OiAzLiIsIm1pbmlt
  dW0iOjAsInR5cGUiOiJpbnRlZ2VyIn19fQ==
`);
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
    throw mk(fromErrno(error), /m1hc/u);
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
