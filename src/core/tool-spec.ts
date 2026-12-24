import { type RawRecord, requireRecord } from './record-guard.js';
import type { Ro } from './readonly.js';
import type { ToolSpec } from './types.js';
import type { TSchema } from '@sinclair/typebox';
type PipeMode = ToolSpec<never>['pipeable'];
type Run<I> = ToolSpec<I>['run'];
type ToolMeta = { readonly description: string; readonly mutates: boolean }
  & { readonly name: string; readonly pipeable: PipeMode };
const asPipeMode = function asPipeMode(value: unknown): PipeMode {
  if (value === false) {
    return value;
  }
  if (value === 'source' || value === 'filter' || value === 'sink') {
    return value;
  }
  throw new TypeError('invalid tool pipe mode');
};
const checkMeta = function checkMeta(record: RawRecord): ToolMeta {
  const { description, ...remainder1 } = record;
  const { mutates, ...remainder2 } = remainder1;
  const { name, pipeable } = remainder2;
  if (
    typeof description !== 'string'
    || typeof mutates !== 'boolean'
    || typeof name !== 'string'
  ) {
    throw new TypeError('invalid tool metadata');
  }
  return { ...{ description, mutates }, ...{ name, pipeable: asPipeMode(pipeable) } };
};
const parseMeta = function parseMeta(source: string): ToolMeta {
  const text: string = Buffer.from(source, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(text);
  const record: RawRecord = requireRecord(parsed, 'invalid tool metadata');
  return checkMeta(record);
};
export const toolSpec = function toolSpec<I>(source: string, call: readonly [Ro<TSchema>, Run<I>]): ToolSpec<I> {
  const meta: ToolMeta = parseMeta(source);
  const [schema, run]: readonly [Ro<TSchema>, Run<I>] = call;
  return { ...meta, ...{ run, schema } };
};
