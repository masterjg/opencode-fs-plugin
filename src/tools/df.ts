import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TLiteral, TObject, TOptional, TString } from "@sinclair/typebox";
import type { StatsFs } from "node:fs";
import { fromErrno, type FsErrorCode } from "../core/errors.js";
import { humanSize } from "../core/format.js";
import { fs } from "../core/runtime.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, readTool } from "./cp.js";
import { checkPath, type CheckedPath } from "./mountpoint.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TOptional<TArray<TString>>; human: TOptional<TBoolean>; inodes: TOptional<TBoolean>; printType: TOptional<TBoolean>; all: TOptional<TBoolean>; }> = closedObject({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Filesystems to report. Default: ['.']." })), human: flagField("Human-readable sizes (`-h`)."), inodes: flagField("Report inode usage (`-i`)."), printType: flagField("Print the filesystem type (`-T`)."), all: flagField("Include pseudo filesystems (`-a`).") });
export const dfTool: ToolSpec<Input> = readTool<Input>("df", "Report filesystem space usage with Linux `df` semantics (`-h`, `-i`, `-T`, `-a`).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  const paths: string[] = input.paths ?? ["."];
  const rows: string[] = [headerRow(input)];
  for (const requested of paths) {
    const target: CheckedPath = await checkPath(ctx, requested, false);
    const stats: StatsFs = await statfsOf(target.full);
    const type: string = input.printType === true ? `${stats.type.toString(16)} ` : "";
    rows.push(input.inodes === true ? inodeRow(requested, stats, type) : spaceRow(requested, stats, type, input.human === true));
  }
  return textResult(`${rows.join("\n")}\n`, { paths });
});

/**
 * Builds one literal member of a choice field.
 *
 * @param value - Accepted literal value.
 * @returns The literal schema.
 */
export const literalOf = <const V extends string>(value: V): TLiteral<V> => Type.Literal(value);

/**
 * Rethrows a filesystem failure with its stable error code.
 *
 * @param error - Failure raised by a filesystem call or stream.
 * @param code - Fallback code for an unmapped errno.
 * @returns Never; the mapped failure is thrown.
 */
export const fsFailure = (error: unknown, code: FsErrorCode = "io"): never => { throw fromErrno(error, code); };

/**
 * Renders a byte count for a space-usage table.
 *
 * @param bytes - Byte count.
 * @param human - Whether to use human-readable units.
 * @returns The formatted size.
 */
export const formatSize = (bytes: number, human: boolean): string => human ? humanSize(bytes) : String(Math.ceil(bytes / 1024));

/**
 * Renders the table header for the selected columns.
 *
 * @param input - Validated tool input.
 * @returns The header row.
 */
const headerRow = (input: Input): string => {
  const prefix: string = input.printType === true ? "Type " : "";
  if (input.inodes === true) return `${prefix}Filesystem Inodes IUsed IFree IUse% Mounted on`;
  return `${prefix}Filesystem Size Used Avail Use% Mounted on`;
};

/**
 * Stats the filesystem holding one resolved path.
 *
 * @param full - Resolved absolute path.
 * @returns The filesystem statistics.
 */
const statfsOf = async (full: string): Promise<StatsFs> =>
  fs.statfs(full).catch((error: unknown): never => fsFailure(error, "access"));

/**
 * Renders an inode usage row.
 *
 * @param requested - Path as requested by the caller.
 * @param stats - Filesystem statistics.
 * @param type - Filesystem type prefix.
 * @returns The formatted row.
 */
const inodeRow = (requested: string, stats: StatsFs, type: string): string => {
  const used: number = stats.files - stats.ffree;
  const percent: number = stats.files === 0 ? 0 : Math.ceil((used / stats.files) * 100);
  return `${type}${requested} ${String(stats.files)} ${String(used)} ${String(stats.ffree)} ${String(percent)}% ${requested}`;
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
const spaceRow = (requested: string, stats: StatsFs, type: string, human: boolean): string => {
  const total: number = stats.blocks * stats.bsize;
  const free: number = stats.bfree * stats.bsize;
  const available: number = stats.bavail * stats.bsize;
  const used: number = total - free;
  const percent: number = total === 0 ? 0 : Math.ceil((used / total) * 100);
  return `${type}${requested} ${formatSize(total, human)} ${formatSize(used, human)} ${formatSize(available, human)} ${String(percent)}% ${requested}`;
};
