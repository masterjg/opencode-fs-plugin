import { type FileStats, type FollowedTarget, syscall } from "./fsutil-core.js";
import type { DeepReadonly } from "./readonly.js";
import { fs } from "./runtime.js";
import { FsError } from "./errors.js";
import { NO_VALUE } from "./absent.js";
import type { RunContext } from "./types.js";

/**
 * Reports whether a path exists without following a final symlink.
 *
 * @param target - Path to test.
 * @returns Whether the path exists.
 */
export const pathExists = async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
};

/**
 * Issues one more syscall.
 *
 * @param run - Callback.
 * @returns Its result.
 */
const runOptional = async function runOptional<T>(run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== "not-found") {throw error;}
    return NO_VALUE;
  }
};

/**
 * Reads the stats of an explicitly requested reference path.
 *
 * @param ctx - Run context.
 * @param reference - Reference path.
 * @returns Reference stats.
 */
export const referenceStats = async (ctx: DeepReadonly<RunContext>, reference: string): Promise<FileStats> => {
  const target: FollowedTarget = await ctx.sandbox.resolveFollow(reference);
  await ctx.permission.assert([{ boundary: ctx.sandbox.boundaryFor(target.full, "file"), target }]);
  return await ctx.sandbox.lstat(target.full, reference);
};

/**
 * Reports the followed inode of a symlink, or undefined when it is missing.
 *
 * @param ctx - Run context.
 * @param requested - Requested symlink path.
 * @returns Device and inode numbers.
 */
export const symlinkReferent = async function symlinkReferent(ctx: DeepReadonly<RunContext>, requested: string): Promise<{ dev: number; ino: number } | undefined> {
  const stats: Awaited<ReturnType<typeof fs.stat>> | undefined = await runOptional(async () : Promise<Awaited<ReturnType<typeof fs.stat>>> => {
    const followed: FollowedTarget = await ctx.sandbox.resolveFollow(requested);
    return await ctx.sandbox.stat(followed.full, requested);
  });
  if (typeof stats === "undefined") {return NO_VALUE;}
  return { dev: Number(stats.dev), ino: Number(stats.ino) };
};

/**
 * Returns existing stats or undefined when the target is missing.
 *
 * @param ctx - Run context.
 * @param full - Canonical path.
 * @param requested - Original requested path.
 * @returns Stats or undefined.
 */
export const sandboxLstatOptional = async (ctx: DeepReadonly<Pick<RunContext, "sandbox">>, full: string, requested: string): Promise<FileStats | undefined> => await runOptional(async () : Promise<FileStats> => await ctx.sandbox.lstat(full, requested));

/**
 * Creates a file when missing and returns its stats.
 *
 * @param ctx - Run context.
 * @param full - Canonical path.
 * @param requested - Original requested path.
 * @returns Target stats.
 */
export const createFileTarget = async function createFileTarget(ctx: DeepReadonly<RunContext>, full: string, requested: string): Promise<FileStats> {
  return await syscall(async () : Promise<FileStats> => {
    const handle: Awaited<ReturnType<typeof fs.open>> = await fs.open(full, "a");
    await handle.close();
    return await ctx.sandbox.lstat(full, requested);
  });
};
