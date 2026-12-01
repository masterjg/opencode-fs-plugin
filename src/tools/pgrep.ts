/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { listProcesses } from "../core/procfs.js";
import { resolveUid } from "../core/fsutil.js";
import { FsError } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ProcessInfo } from "../core/procfs.js";

const Schema: TObject<{ pattern: TString; full: TOptional<TBoolean>; ignoreCase: TOptional<TBoolean>; user: TOptional<TString>; newest: TOptional<TBoolean>; oldest: TOptional<TBoolean>; count: TOptional<TBoolean>; delimiter: TOptional<TString>; }> = Type.Object(
  {
    pattern: Type.String({ minLength: 1, description: "Process name or command-line regex." }),
    full: Type.Optional(Type.Boolean({ description: "Match the full command line instead of the name." })),
    ignoreCase: Type.Optional(Type.Boolean({ description: "Case-insensitive match." })),
    user: Type.Optional(Type.String({ description: "Only processes owned by this user name or uid." })),
    newest: Type.Optional(Type.Boolean({ description: "Return only the newest match." })),
    oldest: Type.Optional(Type.Boolean({ description: "Return only the oldest match." })),
    count: Type.Optional(Type.Boolean({ description: "Print only the match count." })),
    delimiter: Type.Optional(Type.String({ description: "Separator between pids. Default: newline." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const pgrepTool: ToolSpec<Input> = {
  name: "pgrep",
  description:
    "Find processes by name or command-line regex using /proc (`-f`, `-i`, `-u`, `-n`, `-o`, `-c`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }): Promise<ToolResult> {
    await ctx.permission.assertTrusted([input.pattern]);
    if (input.newest === true && input.oldest === true) {
      throw new FsError("newest and oldest are mutually exclusive.", "invalid");
    }
    const regex: RegExp = compilePattern(input.pattern, input.ignoreCase === true);
    const uid: number | undefined = input.user === undefined ? undefined : await resolveUid(input.user);
    const rows: ProcessInfo[] = await listProcesses(ctx.concurrency, ctx.signal);
    const matches: ProcessInfo[] = selectMatches(rows, {
      regex,
      uid,
      full: input.full === true,
      newest: input.newest === true,
      oldest: input.oldest === true,
    });

    if (input.count === true) return textResult(`${matches.length}\n`, { matched: matches.length });

    const delimiter: string = input.delimiter ?? "\n";
    return textResult(
      matchText(matches, delimiter),
      { matched: matches.length },
      matches.length > 0 ? 0 : 1,
    );
  },
};

interface MatchOptions {
  regex: RegExp;
  uid: number | undefined;
  full: boolean;
  newest: boolean;
  oldest: boolean;
}

/**
 * Compile the process pattern.
 *
 * @param {string} pattern - Requested pattern.
 * @param {boolean} ignoreCase - Whether matching is case-insensitive.
 * @returns {RegExp} Compiled matcher.
 */
function compilePattern(pattern: string, ignoreCase: boolean): RegExp {
  try {
    return new RegExp(pattern, ignoreCase ? "i" : "");
  } catch (error: unknown) {
    throw new FsError(`Invalid pattern: ${(error as Error).message}`, "invalid");
  }
}

/**
 * Filter the process table and apply the newest/oldest selection.
 *
 * @param {ProcessInfo[]} rows - Process table.
 * @param {MatchOptions} options - Filter options.
 * @returns {ProcessInfo[]} Selected processes.
 */
function selectMatches(rows: ProcessInfo[], options: MatchOptions): ProcessInfo[] {
  const found: ProcessInfo[] = rows
    .filter((row: ProcessInfo): boolean => options.uid === undefined || row.uid === options.uid)
    .filter((row: ProcessInfo): boolean => options.regex.test(options.full ? row.command : row.comm));
  if (options.newest) return found.sort((a: ProcessInfo, b: ProcessInfo): number => b.startTime - a.startTime).slice(0, 1);
  if (options.oldest) return found.sort((a: ProcessInfo, b: ProcessInfo): number => a.startTime - b.startTime).slice(0, 1);
  return found;
}

/**
 * Render the matched pids.
 *
 * @param {ProcessInfo[]} matches - Selected processes.
 * @param {string} delimiter - Separator between pids.
 * @returns {string} Rendered pid list.
 */
function matchText(matches: ProcessInfo[], delimiter: string): string {
  if (matches.length === 0) return "";
  return `${matches.map((row: ProcessInfo): number => row.pid).join(delimiter)}${delimiter}`;
}
