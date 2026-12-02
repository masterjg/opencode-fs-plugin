import { pathExists } from "../core/fsutil.js";
import { createTwoFilesPatch } from "diff";
import { Type, type Static } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { outputBoundary, throwIfAborted } from "../core/safe-output.js";
import { textResult, type RunContext, type ToolSpec } from "../core/types.js";
import type { ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

type Input = Static<typeof Schema>;

const Schema = Type.Object(
  {
    left: Type.String({ minLength: 1 }),
    right: Type.String({ minLength: 1 }),
    unified: Type.Optional(Type.Integer({ minimum: 0, description: "Context lines (`-U`). Default: 3." })),
    brief: Type.Optional(Type.Boolean({ description: "Only report whether files differ (`-q`)." })),
    recursive: Type.Optional(Type.Boolean({ description: "Compare directories recursively (`-r`)." })),
    ignoreWhitespace: Type.Optional(Type.Boolean({ description: "Ignore whitespace changes (`-w`)." })),
    ignoreCase: Type.Optional(Type.Boolean({ description: "Ignore case (`-i`)." })),
    exclude: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Exclude globs for directories." })),
  },
  { additionalProperties: false },
);

const Description: string =
  "Compare files or directories with common `diff` semantics (`-u`, `-q`, `-r`, `-w`, `-i`, " +
  "`-U`, `--exclude`). Differences return exit code 1.";

interface DiffCall { readonly ctx: RunContext; readonly input: Input }

interface DiffTargets {
  left: ResolvedTarget;
  right: ResolvedTarget;
  leftStats: Stats | BigIntStats;
  rightStats: Stats | BigIntStats;
}

type DiffItem =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "file"; readonly left: string; readonly right: string };

interface DirPair { readonly left: string; readonly right: string }

interface Step<T> { readonly value: T; readonly call: DiffCall }

export const diffTool: ToolSpec<Input> = {
  name: "diff",
  description: Description,
  schema: Schema,
  pipeable: false,
  mutates: false,
  run: (ctx: RunContext, input: Input): Promise<ToolResult> => compare({ ctx, input }),
};

/**
 * Compares the two operands, dispatching to the directory or file strategy.
 *
 * @param call - Run context and tool input.
 * @returns The comparison result.
 */
async function compare(call: DiffCall): Promise<ToolResult> {
  const { ctx } = call;
  const { input } = call;
  const left: ResolvedTarget = await ctx.sandbox.resolveFollow(input.left);
  const right: ResolvedTarget = await ctx.sandbox.resolveFollow(input.right);
  const leftStats: Stats | BigIntStats = await ctx.sandbox.lstat(left.full, input.left);
  const rightStats: Stats | BigIntStats = await ctx.sandbox.lstat(right.full, input.right);
  const stats: readonly (Stats | BigIntStats)[] = [leftStats, rightStats];
  await ctx.permission.assert(
    [left, right].map((target: ResolvedTarget, index: number) => ({
      target,
      boundary: ctx.sandbox.boundaryFor(target.full, boundaryKind(stats[index])),
    })),
  );
  if (leftStats.isDirectory() || rightStats.isDirectory()) {
    return await compareDirectories({ value: { left, right, leftStats, rightStats }, call });
  }
  const leftData: Buffer = await readDiffInput(left.full);
  const rightData: Buffer = await readDiffInput(right.full);
  if (leftData.equals(rightData)) return result(true);
  if (looksBinary(leftData, rightData)) {
    return result(false, `Binary files ${input.left} and ${input.right} differ\n`);
  }
  if (input.brief === true) {
    return result(false, `Files ${input.left} and ${input.right} differ\n`);
  }
  const oldText: string = normalizeText(leftData.toString("utf8"), input);
  const newText: string = normalizeText(rightData.toString("utf8"), input);
  if (oldText === newText) return result(true);
  return result(false, patchFor(input.left, input.right, oldText, newText, Number(input.unified)));
}

/**
 * Compares two directory trees unless recursion is not requested.
 *
 * @param request - Resolved operands with the run context and tool input.
 * @returns The comparison result.
 */
async function compareDirectories(request: Step<DiffTargets>): Promise<ToolResult> {
  const { value: targets } = request;
  const { call } = request;
  const { input, ctx } = call;
  if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
    return result(false, `File ${input.left} is a directory while file ${input.right} is not\n`);
  }
  if (input.recursive !== true) {
    return result(false, `Common subdirectories: ${input.left} and ${input.right}\n`);
  }
  const pair: DirPair = { left: targets.left.full, right: targets.right.full };
  const items: DiffItem[] = await collectItems({ value: pair, call });
  const rendered: (string | undefined)[] = await mapLimit(
    items,
    Math.max(1, ctx.concurrency),
    async (item: DiffItem): Promise<string | undefined> => {
      if (item.kind === "text") return item.text;
      const [oldData, newData]: [Buffer, Buffer] = await Promise.all([
        readDiffFile({ value: item.left, call }),
        readDiffFile({ value: item.right, call }),
      ]);
      if (oldData.equals(newData)) return undefined;
      return patchFor(item.left, item.right, oldData.toString("utf8"), newData.toString("utf8"), input.unified ?? 3);
    },
    ctx.signal,
  );
  const lines: string[] = rendered.filter((line: string | undefined): line is string => line !== undefined);
  return textResult(lines.join(""), { differences: lines.length > 0 }, lines.length > 0 ? 1 : 0);
}

/**
 * Builds a comparison result for equal or differing operands.
 *
 * @param equal - Whether the operands compare equal.
 * @param message - Line to print when they differ.
 * @returns The comparison result.
 */
function result(equal: boolean, message: string = ""): ToolResult {
  return textResult(message, { differences: !equal }, equal ? 0 : 1);
}

/**
 * Chooses the permission boundary kind for one operand stat.
 *
 * @param stats - Operand stats, when available.
 * @returns `directory` for directories, otherwise `file`.
 */
function boundaryKind(stats: Stats | BigIntStats | undefined): "directory" | "file" {
  return stats?.isDirectory() === true ? "directory" : "file";
}

/**
 * Returns true when either compared body contains a NUL byte.
 *
 * @param leftBody - Left file bytes.
 * @param rightBody - Right file bytes.
 * @returns Whether the pair should be reported as binary.
 */
function looksBinary(leftBody: Buffer, rightBody: Buffer): boolean {
  return leftBody.includes(0) || rightBody.includes(0);
}

/**
 * Reads one side of a file comparison, mapping a read error to a filesystem
 * error with the usual `access` code.
 *
 * @param full - Absolute source path.
 * @returns The file bytes.
 */
async function readDiffInput(full: string): Promise<Buffer> {
  return await fs.readFile(full).catch((error: unknown) : never => {
    throw fromErrno(error);
  });
}

/**
 * Applies the case and whitespace comparison options to one text.
 *
 * @param text - Decoded file text.
 * @param input - Tool input.
 * @returns The normalized text.
 */
function normalizeText(text: string, input: Input): string {
  const cased: string = input.ignoreCase === true ? text.toLowerCase() : text;
  return input.ignoreWhitespace === true ? cased.replaceAll(/\s+/g, "") : cased;
}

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
function patchFor(left: string, right: string, oldText: string, newText: string, unified: number): string {
  return createTwoFilesPatch(left, right, oldText, newText, "", "", { context: unified });
}

/**
 * Collects the entries of a directory pair, descending into common
 * subdirectories in name order.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns Planned entries in comparison order.
 */
async function collectItems(request: Step<DirPair>): Promise<DiffItem[]> {
  const items: DiffItem[] = [];
  const { value: pair } = request;
  const { call } = request;
  const names: Set<string> = await collectNames({ value: [pair.left, pair.right], call });
  for (const name of [...names].sort()) {
    throwIfAborted(call.ctx.signal);
    const leftPath: string = path.join(pair.left, name);
    const rightPath: string = path.join(pair.right, name);
    const leftExists: boolean = await pathExists(leftPath);
    const rightExists: boolean = await pathExists(rightPath);
    if (!leftExists || !rightExists) {
      items.push(missingItem(pair, name, leftExists));
      continue;
    }
    const leftStats: Stats = await fs.lstat(leftPath);
    const rightStats: Stats = await fs.lstat(rightPath);
    if (leftStats.isDirectory() && rightStats.isDirectory()) {
      items.push(...await collectItems({ value: { left: leftPath, right: rightPath }, call }));
      continue;
    }
    if (leftStats.isDirectory() !== rightStats.isDirectory()) {
      items.push({ kind: "text", text: `File ${leftPath} is a directory while file ${rightPath} is not\n` });
      continue;
    }
    items.push({ kind: "file", left: leftPath, right: rightPath });
  }
  return items;
}

/**
 * Collects the union of both directory listings, applying exclusion globs.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns The union of entry names.
 */
async function collectNames(request: Step<readonly string[]>): Promise<Set<string>> {
  throwIfAborted(request.call.ctx.signal);
  const names: Set<string> = new Set<string>();
  for (const dir of request.value) {
    throwIfAborted(request.call.ctx.signal);
    for (const name of await fs.readdir(dir)) {
      throwIfAborted(request.call.ctx.signal);
      if (isExcluded(name, request.call.input.exclude)) continue;
      names.add(name);
    }
  }
  return names;
}

/**
 * Builds the "Only in" entry for a name that exists on one side only.
 *
 * @param pair - The two directory roots.
 * @param name - Entry name.
 * @param leftExists - Whether the left side has the entry.
 * @returns The informational entry.
 */
function missingItem(pair: DirPair, name: string, leftExists: boolean): DiffItem {
  const source: string = leftExists ? pair.left : pair.right;
  return { kind: "text", text: `Only in ${source}: ${name}\n` };
}

/**
 * Returns true when the entry name contains one of the exclusion globs.
 *
 * @param name - Entry name.
 * @param exclude - Exclusion globs.
 * @returns Whether the name is excluded.
 */
function isExcluded(name: string, exclude: string[] | undefined): boolean {
  return exclude?.some((pattern: string): boolean => name.includes(pattern.replaceAll("*", ""))) === true;
}

/**
 * Recursive diff reads regular children directly. A symlink child is resolved
 * and gated first, so an external link cannot be read without permission.
 *
 * @param request - Run context, tool input and child path.
 * @returns The child bytes.
 */
async function readDiffFile(request: Step<string>): Promise<Buffer> {
  if ((await fs.lstat(request.value)).isSymbolicLink()) {
    const { call, value: file } = request;
    const target: ResolvedTarget = await call.ctx.sandbox.resolveFollow(file);
    await call.ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
    return fs.readFile(target.full);
  }
  return fs.readFile(request.value);
}
