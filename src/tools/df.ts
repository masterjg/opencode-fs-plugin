import { type CheckedPath, checkPath } from './mountpoint.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { fromErrno, type FsErrorCode } from '../core/errors.js';
import {
  HUNDRED,
  KIBIBYTE,
  SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { humanSize } from '../core/format.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { StatsFs } from 'node:fs';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
all:b?
human:b?
inodes:b?
paths:s[]?
printType:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFsbCI6eyJkZXNjcmlw
  dGlvbiI6IkluY2x1ZGUgcHNldWRvIGZpbGVzeXN0ZW1zIChgLWFgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJodW1hbiI6eyJkZXNj
  cmlwdGlvbiI6Ikh1bWFuLXJlYWRhYmxlIHNpemVzIChgLWhgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJpbm9kZXMiOnsiZGVzY3Jp
  cHRpb24iOiJSZXBvcnQgaW5vZGUgdXNhZ2UgKGAtaWApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7ImRlc2NyaXB0aW9u
  IjoiRmlsZXN5c3RlbXMgdG8gcmVwb3J0LiBEZWZhdWx0OiBbJy4nXS4iLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5n
  dGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInByaW50VHlwZSI6eyJkZXNjcmlwdGlvbiI6IlByaW50IHRoZSBmaWxlc3lzdGVtIHR5
  cGUgKGAtVGApLiIsInR5cGUiOiJib29sZWFuIn19fQ==
`);
export const fsFailure = (error: unknown, code: FsErrorCode = 'io'): never => {
  throw fromErrno(error, code);
};
export const formatSize = (bytes: number, human: boolean): string => {
  if (human) {
    return humanSize(bytes);
  }
  return String(Math.ceil(bytes / KIBIBYTE));
};
const headerRow = (input: Ro<Input>): string => {
  const prefix: string = input.printType ?? false ? 'Type ' : '';
  if (input.inodes ?? false) {
    return `${prefix}Filesystem Inodes IUsed IFree IUse% Mounted on`;
  }
  return `${prefix}Filesystem Size Used Avail Use% Mounted on`;
};
const statfsOf = async (full: string): Promise<StatsFs> => await fs.statfs(full).catch(
  (error: unknown): never => fsFailure(error, 'access'),
);
const inodeRow = (requested: string, stats: Ro<StatsFs>, type: string): string => {
  const used: number = stats.files - stats.ffree;
  const ratio: number = used / stats.files;
  const percent: number = stats.files === ZERO ? ZERO : Math.ceil(ratio * HUNDRED);
  return [
    `${type}${requested}`,
    String(stats.files),
    String(used),
    String(stats.ffree),
    `${String(percent)}%`,
    requested,
  ].join(' ');
};
const spaceRow = (requested: string, stats: Ro<StatsFs>, type: string, human: boolean): string => {
  const total: number = stats.blocks * stats.bsize;
  const free: number = stats.bfree * stats.bsize;
  const available: number = stats.bavail * stats.bsize;
  const used: number = total - free;
  const ratio: number = used / total;
  const percent: number = total === ZERO ? ZERO : Math.ceil(ratio * HUNDRED);
  return [
    `${type}${requested}`,
    formatSize(total, human),
    formatSize(used, human),
    formatSize(available, human),
    `${String(percent)}%`,
    mk(requested, /mwu/u),
  ].join(' ');
};
const DF_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlJlcG9ydCBmaWxlc3lzdGVtIHNwYWNlIHVzYWdlIHdpdGggTGludXggYGRmYCBzZW1hbnRpY3MgKGAt
  aGAsIGAtaWAsIGAtVGAsIGAtYWApLiIsIm11dGF0ZXMiOmZhbHNlLCJuYW1lIjoiZGYiLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const dfTool: ToolSpec<Input> = toolSpec<Input>(DF_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const paths: readonly string[] = input.paths ?? ['.'];
    const rows: string[] = [headerRow(input)];
    await eachSequential(paths, async (requested): Promise<void> => {
      const target: Extract<CheckedPath, unknown> = await checkPath(
        ctx,
        requested,
        false,
      );
      const stats: StatsFs = await statfsOf(target.full);
      const type: string = input.printType ?? false ? `${stats.type.toString(SIXTEEN)} ` : '';
      rows.push(
        input.inodes ?? false
          ? inodeRow(
            requested,
            stats,
            type,
          )
          : spaceRow(
            requested,
            stats,
            type,
            input.human ?? false,
          ),
      );
    });
    return textResult(`${rows.join('\n')}\n`, { paths });
  },
]);
