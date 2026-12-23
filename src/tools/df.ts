import { type CheckedPath, checkPath } from './mountpoint.js';
import {
  closedObject,
  flagField,
  readTool,
} from './cp.js';
import { fromErrno, type FsErrorCode } from '../core/errors.js';
import {
  HUNDRED,
  KIBIBYTE,
  ONE,
  SIXTEEN,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TLiteral,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { humanSize } from '../core/format.js';
import type { StatsFs } from 'node:fs';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  all: TOptional<TBoolean>;
  human: TOptional<TBoolean>;
  inodes: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
  printType: TOptional<TBoolean>;
}> = closedObject({
  all: flagField('Include pseudo filesystems (`-a`).'),
  human: flagField('Human-readable sizes (`-h`).'),
  inodes: flagField('Report inode usage (`-i`).'),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: "Filesystems to report. Default: ['.']." }),
  ),
  printType: flagField('Print the filesystem type (`-T`).'),
});

/**
 * Builds one literal member of a choice field.
 *
 * @param value - Accepted literal value.
 * @returns The literal schema.
 */
export const literalOf = <const V extends string>(value: V): TLiteral<V> => typebox.literal(value);

/**
 * Rethrows a filesystem failure with its stable error code.
 *
 * @param error - Failure raised by a filesystem call or stream.
 * @param code - Fallback code for an unmapped errno.
 * @returns Never; the mapped failure is thrown.
 */
export const fsFailure = (error: unknown, code: FsErrorCode = 'io'): never => {
  throw fromErrno(error, code);
};

/**
 * Renders a byte count for a space-usage table.
 *
 * @param bytes - Byte count.
 * @param human - Whether to use human-readable units.
 * @returns The formatted size.
 */
export const formatSize = (bytes: number, human: boolean): string => {
  if (human) {
    return humanSize(bytes);
  }
  return String(Math.ceil(bytes / KIBIBYTE));
};

/**
 * Renders the table header for the selected columns.
 *
 * @param input - Validated tool input.
 * @returns The header row.
 */
const headerRow = (input: DeepReadonly<Input>): string => {
  const prefix: string = input.printType ?? false ? 'Type ' : '';
  if (input.inodes ?? false) {
    return `${prefix}Filesystem Inodes IUsed IFree IUse% Mounted on`;
  }
  return `${prefix}Filesystem Size Used Avail Use% Mounted on`;
};

/**
 * Stats the filesystem holding one resolved path.
 *
 * @param full - Resolved absolute path.
 * @returns The filesystem statistics.
 */
const statfsOf = async (full: string): Promise<StatsFs> => await fs.statfs(full).catch(
  (error: unknown): never => fsFailure(error, 'access'),
);

/**
 * Renders an inode usage row.
 *
 * @param requested - Path as requested by the caller.
 * @param stats - Filesystem statistics.
 * @param type - Filesystem type prefix.
 * @returns The formatted row.
 */
const inodeRow = (requested: string, stats: DeepReadonly<StatsFs>, type: string): string => {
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

/**
 * Renders a block usage row.
 *
 * @param requested - Path as requested by the caller.
 * @param stats - Filesystem statistics.
 * @param type - Filesystem type prefix.
 * @param human - Whether to use human-readable sizes.
 * @returns The formatted row.
 */
const spaceRow = (requested: string, stats: DeepReadonly<StatsFs>, type: string, human: boolean): string => {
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
    requested,
  ].join(' ');
};
export const dfTool: ToolSpec<Input> = readTool<Input>(
  'df',
  'Report filesystem space usage with Linux `df` semantics (`-h`, `-i`, `-T`, `-a`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const paths: readonly string[] = input.paths ?? ['.'];
    const rows: string[] = [headerRow(input)];
    await eachSequential(paths, async (requested): Promise<void> => {
      const target: CheckedPath = await checkPath(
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
);
