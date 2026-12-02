import { createTwoFilesPatch } from "diff";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { BigIntStats, Stats } from "node:fs";
import { fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { outputBoundary, throwIfAborted } from "../core/safe-output.js";
import { textResult, type RunContext, type ToolSpec } from "../core/types.js";
import type { ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ left: TString; right: TString; unified: TOptional<TInteger>; brief: TOptional<TBoolean>; recursive: TOptional<TBoolean>; ignoreWhitespace: TOptional<TBoolean>; ignoreCase: TOptional<TBoolean>; exclude: TOptional<TArray<TString>>; }> = Type.Object(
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

type Input = Static<typeof Schema>;

interface DiffTargets {
  left: ResolvedTarget;
  right: ResolvedTarget;
  leftStats: Stats | BigIntStats;
  rightStats: Stats | BigIntStats;
}

export const diffTool: ToolSpec<Input> = {
  name: "diff",
  description:
    "Compare files or directories with common `diff` semantics (`-u`, `-q`, `-r`, `-w`, `-i`, " +
    "`-U`, `--exclude`). Differences return exit code 1.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }) : Promise<ToolResult> {
    const targets: DiffTargets = await resolveDiffTargets(ctx, input);
    if (targets.leftStats.isDirectory() || targets.rightStats.isDirectory()) {
      return diffDirectories(
        targets,
        input,
        ctx,
      );
    }
    return diffFileContents(targets, input);
  },
};

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @returns {Promise<DiffTargets>}
 */
async function resolveDiffTargets(ctx: RunContext, input: Input): Promise<DiffTargets> {
  const left: ResolvedTarget = await ctx.sandbox.resolveFollow(input.left);
  const right: ResolvedTarget = await ctx.sandbox.resolveFollow(input.right);
  const leftStats: Stats | BigIntStats = await ctx.sandbox.lstat(left.full, input.left);
  const rightStats: Stats | BigIntStats = await ctx.sandbox.lstat(right.full, input.right);
  await ctx.permission.assert([
    {
      target: left,
      boundary: ctx.sandbox.boundaryFor(left.full, leftStats.isDirectory() ? "directory" : "file"),
    },
    {
      target: right,
      boundary: ctx.sandbox.boundaryFor(right.full, rightStats.isDirectory() ? "directory" : "file"),
    },
  ]);
  return {
    left,
    right,
    leftStats,
    rightStats,
  };
}

/**
 * @param {DiffTargets} targets
 * @param {Input} input
 * @param {RunContext} ctx
 * @returns {Promise<ToolResult>}
 */
async function diffDirectories(
  targets: DiffTargets,
  input: Input,
  ctx: RunContext,
): Promise<ToolResult> {
  if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
    return textResult(
      `File ${input.left} is a directory while file ${input.right} is not\n`,
      {},
      1,
    );
  }
  if (input.recursive !== true) {
    return textResult(
      `Common subdirectories: ${input.left} and ${input.right}\n`,
      {},
      1,
    );
  }
  const lines: string[] = await diffDirs(
    targets.left.full,
    targets.right.full,
    input,
    ctx,
  );
  return textResult(
    lines.join(""),
    { differences: lines.length > 0 },
    lines.length > 0 ? 1 : 0,
  );
}

/**
 * @param {DiffTargets} targets
 * @param {Input} input
 * @returns {Promise<ToolResult>}
 */
async function diffFileContents(targets: DiffTargets, input: Input): Promise<ToolResult> {
  const leftData: Buffer = await readDiffInput(targets.left.full);
  const rightData: Buffer = await readDiffInput(targets.right.full);
  if (leftData.equals(rightData)) return textResult(
    "",
    { differences: false },
    0,
  );
  if (leftData.includes(0) || rightData.includes(0)) {
    return textResult(
      `Binary files ${input.left} and ${input.right} differ\n`,
      { differences: true },
      1,
    );
  }
  if (input.brief === true) {
    return textResult(
      `Files ${input.left} and ${input.right} differ\n`,
      { differences: true },
      1,
    );
  }
  const oldText: string = normalizeText(leftData.toString("utf8"), input);
  const newText: string = normalizeText(rightData.toString("utf8"), input);
  if (oldText === newText) return textResult(
    "",
    { differences: false },
    0,
  );
  return textResult(
    createPatch(
      input.left,
      input.right,
      oldText,
      newText,
      input.unified,
    ),
    { differences: true },
    1,
  );
}

/**
 * Read one side of a file comparison, mapping a read error to a filesystem
 * error with the usual `access` code.
 *
 * @param {string} full
 * @returns {Promise<Buffer>}
 */
async function readDiffInput(full: string): Promise<Buffer> {
  return await fs.readFile(full).catch((error: unknown) : never => {
    throw fromErrno(error);
  });
}

/**
 * @param {string} text
 * @param {Input} input
 * @returns {string}
 */
function normalizeText(text: string, input: Input): string {
  const cased: string = input.ignoreCase === true ? text.toLowerCase() : text;
  return input.ignoreWhitespace === true ? cased.replaceAll(/\s+/g, "") : cased;
}

/**
 * @param {string} left
 * @param {string} right
 * @param {string} oldText
 * @param {string} newText
 * @param {number} [unified]
 * @returns {string}
 */
function createPatch(
  left: string,
  right: string,
  oldText: string,
  newText: string,
  unified?: number,
): string {
  return createTwoFilesPatch(
    left,
    right,
    oldText,
    newText,
    "",
    "",
    {
      context: Number(unified),
    },
  );
}

type DiffItem =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "file"; readonly left: string; readonly right: string };

/**
 * @param {string} left
 * @param {string} right
 * @param {Input} input
 * @param {RunContext} ctx
 * @returns {Promise<string[]>}
 */
async function diffDirs(
  left: string,
  right: string,
  input: Input,
  ctx: RunContext,
): Promise<string[]> {
  const items: DiffItem[] = [];
  await planDir(
    left,
    right,
    input,
    items,
    ctx.signal,
  );

  const files: { readonly kind: "file"; readonly left: string; readonly right: string; }[] = items.filter((item: DiffItem): item is Extract<DiffItem, { kind: "file" }> => item.kind === "file");
  const patches: (string | undefined)[] = await mapLimit(
    files,
    Math.max(1, ctx.concurrency),
    async (item: { readonly kind: "file"; readonly left: string; readonly right: string; }) : Promise<string | undefined> => {
    const [leftData, rightData]: [Buffer, Buffer] = await Promise.all([
      readDiffFile(ctx, item.left),
      readDiffFile(ctx, item.right),
    ]);
    if (leftData.equals(rightData)) return undefined;
    return createTwoFilesPatch(
      item.left,
      item.right,
      leftData.toString("utf8"),
      rightData.toString("utf8"),
      "",
      "",
      { context: input.unified ?? 3 },
    );
  },
    ctx.signal,
  );

  const output: string[] = [];
  let index: number = 0;
  for (const item of items) {
    if (item.kind === "text") {
      output.push(item.text);
      continue;
    }
    const patch: string | undefined = patches[index++];
    if (patch !== undefined) output.push(patch);
  }
  return output;
}

/**
 * @param {string} left
 * @param {string} right
 * @param {Input} input
 * @param {DiffItem[]} items
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function planDir(
  left: string,
  right: string,
  input: Input,
  items: DiffItem[],
  signal: AbortSignal,
): Promise<void> {
  const names: Set<string> = await collectNames(
    [left, right],
    input.exclude,
    signal,
  );
  const sortedNames: string[] = [...names].sort();
  for (const name of sortedNames) {
    throwIfAborted(signal);
    await planEntry(
      left,
      right,
      name,
      input,
      items,
      signal,
    );
  }
}

/**
 * @param {string[]} directories
 * @param {string[] | undefined} exclude
 * @param {AbortSignal} signal
 * @returns {Promise<Set<string>>}
 */
async function collectNames(
  directories: string[],
  exclude: string[] | undefined,
  signal: AbortSignal,
): Promise<Set<string>> {
  const names: Set<string> = new Set<string>();
  for (const dir of directories) {
    throwIfAborted(signal);
    const entries: string[] = await fs.readdir(dir);
    for (const name of entries) {
      throwIfAborted(signal);
      if (isExcluded(name, exclude)) continue;
      names.add(name);
    }
  }
  return names;
}

/**
 * @param {string} name
 * @param {string[] | undefined} exclude
 * @returns {boolean}
 */
function isExcluded(name: string, exclude: string[] | undefined): boolean {
  return exclude?.some((pattern: string) : boolean => name.includes(pattern.replaceAll("*", ""))) === true;
}

/**
 * @param {string} left
 * @param {string} right
 * @param {string} name
 * @param {Input} input
 * @param {DiffItem[]} items
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function planEntry(
  left: string,
  right: string,
  name: string,
  input: Input,
  items: DiffItem[],
  signal: AbortSignal,
): Promise<void> {
  const leftPath: string = path.join(left, name);
  const rightPath: string = path.join(right, name);
  const leftExists: boolean = await exists(leftPath);
  const rightExists: boolean = await exists(rightPath);
  if (!leftExists || !rightExists) {
    items.push({ kind: "text", text: `Only in ${leftExists ? left : right}: ${name}\n` });
    return;
  }
  const leftStats: Stats = await fs.lstat(leftPath);
  const rightStats: Stats = await fs.lstat(rightPath);
  if (leftStats.isDirectory() && rightStats.isDirectory()) {
    await planDir(
      leftPath,
      rightPath,
      input,
      items,
      signal,
    );
    return;
  }
  if (leftStats.isDirectory() !== rightStats.isDirectory()) {
    items.push({ kind: "text", text: `File ${leftPath} is a directory while file ${rightPath} is not\n` });
    return;
  }
  items.push({
    kind: "file",
    left: leftPath,
    right: rightPath,
  });
}

/**
 * Recursive diff reads regular children directly. A symlink child is resolved
 * and gated first, so an external link cannot read without permission.
 *
 * @param {RunContext} ctx
 * @param {string} file
 * @returns {Promise<Buffer>}
 */
async function readDiffFile(ctx: RunContext, file: string): Promise<Buffer> {
  const stats: Stats = await fs.lstat(file);
  if (!stats.isSymbolicLink()) return fs.readFile(file);
  const target: ResolvedTarget = await ctx.sandbox.resolveFollow(file);
  await ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);
  return fs.readFile(target.full);
}

/**
 * @param {string} target
 * @returns {Promise<boolean>}
 */
async function exists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}
