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
{"additionalProperties":false,"type":"object","properties":{"all":{"description":"Include pseudo \
filesystems (\`-a\`).","type":"boolean"},"human":{"description":"Human-readable sizes (\`-h\`).",\
"type":"boolean"},"inodes":{"description":"Report inode usage (\`-i\`).","type":"boolean"},\
"paths":{"description":"Filesystems to report. Default: ['.'].","type":"array","items":{"minLength":1,\
"type":"string"}},"printType":{"description":"Print the filesystem type (\`-T\`).","type":"boolean"}}}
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
{"description":"Report filesystem space usage with Linux \`df\` semantics (\`-h\`, \`-i\`, \`-T\`, \
\`-a\`).","mutates":false,"name":"df","pipeable":false}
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
