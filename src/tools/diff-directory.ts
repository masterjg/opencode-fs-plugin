import * as path from "node:path";
import { type DiffItem, type DiffTargets, type DirPair, patchFor, result, type Step } from "./diff-common.js";
import { ONE, THREE, ZERO } from "../core/numbers.js";
import { outputBoundary, throwIfAborted } from "../core/safe-output.js";
import { textResult, type ToolResult } from "../core/types.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { mapLimit } from "../core/parallel.js";
import { NO_VALUE } from "../core/absent.js";
import { pathExists } from "../core/fsutil.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { Stats } from "node:fs";

/**
 * Builds the "Only in" entry for a name that exists on one side only.
 *
 * @param pair - The two directory roots.
 * @param name - Entry name.
 * @param leftExists - Whether the left side has the entry.
 * @returns The informational entry.
 */
const missingItem = function missingItem(pair: DeepReadonly<DirPair>, name: string, leftExists: boolean): DiffItem {
  const source: string = leftExists ? pair.left : pair.right;
  return { kind: "text", text: `Only in ${source}: ${name}\n` };
};
/**
 * Returns true when the entry name contains one of the exclusion globs.
 *
 * @param name - Entry name.
 * @param exclude - Exclusion globs.
 * @returns Whether the name is excluded.
 */
const isExcluded = function isExcluded(name: string, exclude: DeepReadonly<string[] | undefined>): boolean {
  return (exclude?.some((pattern: string): boolean => name.includes(pattern.replaceAll("*", "")))) ?? false;
};
/**
 * Collects the union of both directory listings, applying exclusion globs.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns The union of entry names.
 */
const collectNames = async function collectNames(request: DeepReadonly<Step<readonly string[]>>): Promise<Set<string>> {
  throwIfAborted(request.call.ctx.signal);
  const names: Set<string> = new Set<string>();
  await eachSequential(request.value, async (dir): Promise<void> => {
    throwIfAborted(request.call.ctx.signal);
    for (const name of await fs.readdir(dir)) {
      throwIfAborted(request.call.ctx.signal);
      if (isExcluded(name, request.call.input.exclude)) {continue;}
      names.add(name);
    }
  });
  return names;
};
/**
 * Collects the entries of a directory pair, descending into common
 * subdirectories in name order.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns Planned entries in comparison order.
 */
const collectItems = async function collectItems(request: DeepReadonly<Step<DirPair>>): Promise<DiffItem[]> {
  const items: DiffItem[] = [];
  const { call, value: pair } = request;
  const names: Set<string> = await collectNames({ call, value: [pair.left, pair.right] });
  await eachSequential([...names].sort(), async (name): Promise<void> => {
    throwIfAborted(call.ctx.signal);
    const leftPath: string = path.join(pair.left, name);
    const rightPath: string = path.join(pair.right, name);
    const leftExists: boolean = await pathExists(leftPath);
    const rightExists: boolean = await pathExists(rightPath);
    if (!leftExists || !rightExists) {
      items.push(missingItem(pair, name, leftExists));
      return;
    }
    const leftStats: Stats = await fs.lstat(leftPath);
    const rightStats: Stats = await fs.lstat(rightPath);
    if (leftStats.isDirectory() && rightStats.isDirectory()) {
      items.push(...await collectItems({ call, value: { left: leftPath, right: rightPath } }));
      return;
    }
    if (leftStats.isDirectory() !== rightStats.isDirectory()) {
      items.push({ kind: "text", text: `File ${leftPath} is a directory while file ${rightPath} is not\n` });
      return;
    }
    items.push({ kind: "file", left: leftPath, right: rightPath });
  });
  return items;
};
/**
 * Recursive diff reads regular children directly. A symlink child is resolved
 * and gated first, so an external link cannot be read without permission.
 *
 * @param request - Run context, tool input and child path.
 * @returns The child bytes.
 */
const readDiffFile = async function readDiffFile(request: DeepReadonly<Step<string>>): Promise<Buffer> {
  if ((await fs.lstat(request.value)).isSymbolicLink()) {
    const { call, value: file } = request;
    const target: ResolvedTarget = await call.ctx.sandbox.resolveFollow(file);
    await call.ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
    return await fs.readFile(target.full);
  }
  return await fs.readFile(request.value);
};
/**
 * Compares two directory trees unless recursion is not requested.
 *
 * @param request - Resolved operands with the run context and tool input.
 * @returns The comparison result.
 */
export const compareDirectories = async function compareDirectories(request: DeepReadonly<Step<DiffTargets>>): Promise<ToolResult> {
  const { value: targets } = request;
  const { call } = request;
  const { input, ctx } = call;
  if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
    return result(false, `File ${input.left} is a directory while file ${input.right} is not\n`);
  }
  if (!(input.recursive ?? false)) {
    return result(false, `Common subdirectories: ${input.left} and ${input.right}\n`);
  }
  const pair: DirPair = { left: targets.left.full, right: targets.right.full };
  const items: DiffItem[] = await collectItems({ call, value: pair });
  const rendered: (string | undefined)[] = await mapLimit(
    items,
    Math.max(ONE, ctx.concurrency),
    async (item: DeepReadonly<DiffItem>): Promise<string | undefined> => {
      if (item.kind === "text") {return item.text;}
      const [oldData, newData]: [Buffer, Buffer] = await Promise.all([
        readDiffFile({ call, value: item.left }),
        readDiffFile({ call, value: item.right }),
      ]);
      if (oldData.equals(newData)) {return NO_VALUE;}
      return patchFor(item.left, item.right, oldData.toString("utf8"), newData.toString("utf8"), input.unified ?? THREE);
    },
    ctx.signal,
  );
  const lines: string[] = rendered.filter((line: string | undefined): line is string => typeof line !== "undefined");
  return textResult(lines.join(""), { differences: lines.length > ZERO }, lines.length > ZERO ? ONE : ZERO);
};
