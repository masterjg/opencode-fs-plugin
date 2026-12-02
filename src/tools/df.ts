import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import type { StatsFs } from "node:fs";
import { fromErrno } from "../core/errors.js";
import { humanSize } from "../core/format.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; human: TOptional<TBoolean>; inodes: TOptional<TBoolean>; printType: TOptional<TBoolean>; all: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Filesystems to report. Default: ['.']." })),
    human: Type.Optional(Type.Boolean({ description: "Human-readable sizes (`-h`)." })),
    inodes: Type.Optional(Type.Boolean({ description: "Report inode usage (`-i`)." })),
    printType: Type.Optional(Type.Boolean({ description: "Print the filesystem type (`-T`)." })),
    all: Type.Optional(Type.Boolean({ description: "Include pseudo filesystems (`-a`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const dfTool: ToolSpec<Input> = {
  name: "df",
  description:
    "Report filesystem space usage with Linux `df` semantics (`-h`, `-i`, `-T`, `-a`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; human?: boolean; inodes?: boolean; printType?: boolean; all?: boolean; }) : Promise<ToolResult> {
    const paths: string[] = input.paths ?? ["."];
    const rows: string[] = [headerRow(input)];
    for (const requested of paths) {
      const stats: StatsFs = await statfsFor(ctx, requested);
      rows.push(formatRow(
        requested,
        stats,
        input,
      ));
    }
    return textResult(rows.join("\n") + "\n", { paths });
  },
};

/**
 * @param {Input} input
 * @returns {string}
 */
function headerRow(input: Input): string {
  const typeHeader: "" | "Type " = input.printType === true ? "Type " : "";
  if (input.inodes === true) return `${typeHeader}Filesystem Inodes IUsed IFree IUse% Mounted on`;
  return `${typeHeader}Filesystem Size Used Avail Use% Mounted on`;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @returns {Promise<StatsFs>}
 */
async function statfsFor(ctx: RunContext, requested: string): Promise<StatsFs> {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  await ctx.permission.assert([{ target, boundary: target.full }]);
  try {
    return await fs.statfs(target.full);
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
}

/**
 * @param {string} requested
 * @param {StatsFs} stats
 * @param {Input} input
 * @returns {string}
 */
function formatRow(requested: string, stats: StatsFs, input: Input): string {
  const type: string = input.printType === true ? `${stats.type.toString(16)} ` : "";
  if (input.inodes === true) return inodeRow(
    requested,
    stats,
    type,
  );
  return spaceRow(
    requested,
    stats,
    type,
    input.human === true,
  );
}

/**
 * @param {string} requested
 * @param {StatsFs} stats
 * @param {string} type
 * @returns {string}
 */
function inodeRow(requested: string, stats: StatsFs, type: string): string {
  const used: number = stats.files - stats.ffree;
  const percent: number = stats.files === 0 ? 0 : Math.ceil((used / stats.files) * 100);
  return `${type}${requested} ${String(stats.files)} ${String(used)} ${String(stats.ffree)} ${String(percent)}% ${requested}`;
}

/**
 * @param {string} requested
 * @param {StatsFs} stats
 * @param {string} type
 * @param {boolean} human
 * @returns {string}
 */
function spaceRow(requested: string, stats: StatsFs, type: string, human: boolean): string {
  const total: number = stats.blocks * stats.bsize;
  const free: number = stats.bfree * stats.bsize;
  const available: number = stats.bavail * stats.bsize;
  const used: number = total - free;
  const percent: number = total === 0 ? 0 : Math.ceil((used / total) * 100);
  return `${type}${requested} ${size(total, human)} ${size(used, human)} ${size(available, human)} ${String(percent)}% ${requested}`;
}

/**
 * @param {number} bytes
 * @param {boolean} human
 * @returns {string}
 */
function size(bytes: number, human: boolean): string {
  if (human) return humanSize(bytes);
  return String(Math.ceil(bytes / 1024));
}
