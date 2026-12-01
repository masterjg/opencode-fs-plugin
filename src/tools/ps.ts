/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import { listProcesses } from "../core/procfs.js";
import { lookupUser, resolveUid } from "../core/fsutil.js";
import { FsError } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ProcessInfo } from "../core/procfs.js";

const Schema: TObject<{ pids: TOptional<TArray<TInteger>>; user: TOptional<TString>; command: TOptional<TString>; sortBy: TOptional<TUnion<[
  TLiteral<"pid">,
  TLiteral<"rss">,
  TLiteral<"start">,
]>>; limit: TOptional<TInteger>; noHeader: TOptional<TBoolean>; format: TOptional<TUnion<[TLiteral<"table">, TLiteral<"json">]>>; }> = Type.Object(
  {
    pids: Type.Optional(Type.Array(Type.Integer({ minimum: 1 }), { description: "Only these process ids." })),
    user: Type.Optional(Type.String({ description: "Only processes owned by this user name or uid." })),
    command: Type.Optional(Type.String({ description: "Only processes whose command line matches this regex." })),
    sortBy: Type.Optional(
      Type.Union([
        Type.Literal("pid"),
        Type.Literal("rss"),
        Type.Literal("start"),
      ], {
        description: "Sort key. Default: pid.",
      }),
    ),
    limit: Type.Optional(Type.Integer({ minimum: 1, description: "Maximum rows." })),
    noHeader: Type.Optional(Type.Boolean({ description: "Omit the header row." })),
    format: Type.Optional(
      Type.Union([Type.Literal("table"), Type.Literal("json")], { description: "Output format. Default: table." }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const psTool: ToolSpec<Input> = {
  name: "ps",
  description:
    "List processes from /proc with pid, ppid, owner, state, rss and command. " +
    "Filters by pid, user, or command regex; sorts and formats the result.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }): Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    const uid: number | undefined = input.user === undefined ? undefined : await resolveUid(input.user);
    const regex: RegExp | undefined = input.command === undefined ? undefined : compile(input.command);
    const rows: ProcessInfo[] = await listProcesses(ctx.concurrency, ctx.signal);
    const selected: ProcessInfo[] = selectRows(rows, {
      uid,
      regex,
      pids: input.pids === undefined ? undefined : new Set(input.pids),
    });
    const sorted: ProcessInfo[] = sortRows(selected, input.sortBy ?? "pid");
    const limited: ProcessInfo[] = input.limit === undefined ? sorted : sorted.slice(0, input.limit);
    const withUser: ProcessRow[] = await withOwners(limited);
    if (input.format === "json") return jsonResult(withUser);
    return tableResult(withUser, input.noHeader === true);
  },
};

interface ProcessRow {
  user: string;
  pid: number;
  ppid: number;
  comm: string;
  state: string;
  uid: number;
  rssBytes: number;
  startTime: number;
  threads: number;
  command: string;
}

interface RowFilters {
  uid: number | undefined;
  regex: RegExp | undefined;
  pids: Set<number> | undefined;
}

/**
 * Apply the pid, owner and command filters.
 *
 * @param {ProcessInfo[]} rows - Process table.
 * @param {RowFilters} filters - Active filters.
 * @returns {ProcessInfo[]} Matching rows.
 */
function selectRows(rows: ProcessInfo[], filters: RowFilters): ProcessInfo[] {
  return rows
    .filter((row: ProcessInfo): boolean => filters.pids === undefined || filters.pids.has(row.pid))
    .filter((row: ProcessInfo): boolean => filters.uid === undefined || row.uid === filters.uid)
    .filter((row: ProcessInfo): boolean => filters.regex === undefined || filters.regex.test(row.command));
}

/**
 * Sort rows by the requested key.
 *
 * @param {ProcessInfo[]} rows - Process rows.
 * @param {"start" | "pid" | "rss"} sortBy - Sort key.
 * @returns {ProcessInfo[]} Sorted rows.
 */
function sortRows(rows: ProcessInfo[], sortBy: "start" | "pid" | "rss"): ProcessInfo[] {
  return rows.sort((a: ProcessInfo, b: ProcessInfo): number =>
    sortBy === "rss"
      ? b.rssBytes - a.rssBytes
      : sortBy === "start"
        ? a.startTime - b.startTime
        : a.pid - b.pid);
}

/**
 * Attach the resolved user name to every row.
 *
 * @param {ProcessInfo[]} rows - Process rows.
 * @returns {Promise<ProcessRow[]>} Rows with owner names.
 */
async function withOwners(rows: ProcessInfo[]): Promise<ProcessRow[]> {
  return await Promise.all(
    rows.map(async (row: ProcessInfo): Promise<ProcessRow> => ({ ...row, user: await lookupUser(row.uid) })),
  );
}

/**
 * Render the JSON report.
 *
 * @param {ProcessRow[]} rows - Process rows.
 * @returns {ToolResult} Command result.
 */
function jsonResult(rows: ProcessRow[]): ToolResult {
  return textResult(`${JSON.stringify(
    rows,
    null,
    2,
  )}\n`, { processes: rows.length });
}

/**
 * Render the table report.
 *
 * @param {ProcessRow[]} rows - Process rows.
 * @param {boolean} noHeader - Whether the header row is omitted.
 * @returns {ToolResult} Command result.
 */
function tableResult(rows: ProcessRow[], noHeader: boolean): ToolResult {
  const table: string[] = rows.map((row: ProcessRow): string => [
    String(row.pid).padStart(6),
    String(row.ppid).padStart(6),
    row.user.padEnd(10),
    row.state.padEnd(4),
    String(row.rssBytes).padStart(10),
    row.command,
  ].join(" "));
  const header: string = [
    "PID".padStart(6),
    "PPID".padStart(6),
    "USER".padEnd(10),
    "STAT".padEnd(4),
    "RSS".padStart(10),
    "COMMAND",
  ].join(" ");
  const lines: string[] = noHeader ? table : [header, ...table];
  return textResult(lines.length > 0 ? `${lines.join("\n")}\n` : "", { processes: rows.length });
}

function compile(pattern: string): RegExp {
  try {
    return new RegExp(pattern);
  } catch (error: unknown) {
    throw new FsError(`Invalid command regex: ${(error as Error).message}`, "invalid");
  }
}
