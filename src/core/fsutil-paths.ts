import type { Ctx, RunContext } from './types.js';
import {
  type FileStats,
  type FollowedTarget,
  syscall,
} from './fsutil-core.js';
import {
  fromErrno,
  FsError,
  isMissing,
} from './errors.js';
import { fs } from './runtime.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';

/** Resolves a real path and maps missing paths through the supplied error factory. */
export const realpathOr = async function realpathOr(
  target: string,
  missing: () => FsError,
): Promise<string> {
  return await fs.realpath(target).catch((error: unknown): never => {
    if (!isMissing(error)) {
      throw fromErrno(error, 'access');
    }
    throw missing();
  });
};
export const pathExists = async (target: string): Promise<boolean> => {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
};
const runOptional = async function runOptional<T>(run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== 'not-found') {
      throw error;
    }
    return NO_VALUE;
  }
};
export const referenceStats = async (ctx: Ctx, reference: string): Promise<FileStats> => {
  const target: FollowedTarget = await ctx.sandbox.resolveFollow(reference);
  await ctx.permission.assert([{ boundary: ctx.sandbox.boundaryFor(target.full, 'file'), target }]);
  return await ctx.sandbox.lstat(target.full, reference);
};
export const symlinkReferent = async (
  ctx: Ctx,
  requested: string,
): Promise<{ dev: number; ino: number } | undefined> => {
  const stats: Awaited<ReturnType<typeof fs.stat>> | undefined = await runOptional(
    async (): Promise<Awaited<ReturnType<typeof fs.stat>>> => {
      const followed: FollowedTarget = await ctx.sandbox.resolveFollow(requested);
      return await ctx.sandbox.stat(followed.full, requested);
    },
  );
  if (typeof stats === 'undefined') {
    return NO_VALUE;
  }
  return { dev: Number(stats.dev), ino: Number(stats.ino) };
};
export const sandboxLstatOptional = async (
  ctx: Ro<Pick<RunContext, 'sandbox'>>,
  full: string,
  requested: string,
): Promise<FileStats | undefined> => await runOptional(
  async (): Promise<FileStats> => await ctx.sandbox.lstat(full, requested),
);
export const createFileTarget = async (
  ctx: Ctx,
  full: string,
  requested: string,
): Promise<FileStats> => await syscall(async (): Promise<FileStats> => {
  const handle: Awaited<ReturnType<typeof fs.open>> = await fs.open(full, 'a');
  await handle.close();
  return await ctx.sandbox.lstat(full, requested);
});
