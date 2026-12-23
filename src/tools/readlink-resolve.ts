import * as path from 'node:path';
import {
  errnoCode,
  fromErrno,
  FsError,
  isMissing,
} from '../core/errors.js';
import {
  NUMBER_40,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

export type Mode = 'raw' | 'canonical' | 'existing' | 'missing';

interface LinkRequest {
  readonly ctx: RunContext;
  readonly full: string;
  readonly mode: Mode;
  readonly requested: string;
}

/**
 * Resolve the requested path with the mode-specific sandbox resolver.
 *
 * @param ctx - Run context. @param requested - Requested path. @param mode - Readlink mode. @returns Resolved target.
 */
export const resolveRequested = async (
  ctx: DeepReadonly<RunContext>,
  { requested, mode }: DeepReadonly<{ mode: Mode; requested: string }>,
): Promise<ResolvedTarget> => {
  if (mode === 'missing') {
    return await ctx.sandbox.resolveForCreate(requested);
  }
  return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
};

/**
 * Print the raw symlink target.
 *
 * @param requested - Requested path. @param full - Resolved path. @returns Link target.
 */
const rawLink = async ({ requested, full }: Readonly<{ full: string; requested: string }>): Promise<string> => {
  try {
    return await fs.readlink(full);
  } catch (error: unknown) {
    if (errnoCode(error) === 'EINVAL') {
      throw new FsError(`"${requested}" is not a symbolic link.`, 'not-file');
    }
    throw fromErrno(error);
  }
};

/** A canonical path tail and the requested path used in errors. */
interface DanglingRequest {
  readonly requested: string;
  readonly start: string;
}

/**
 * Follow a canonical path tail until the first missing component.
 *
 * @param request - Path to resolve and the requested path for errors. @returns Resolved path.
 */
const resolveDanglingStep = async (request: DanglingRequest, current: string, depth: number): Promise<string> => {
  if (depth >= NUMBER_40) {
    throw new FsError(`Too many symbolic links: "${request.requested}".`, 'io');
  }
  const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await fs
    .lstat(current)
    .catch((): undefined => NO_VALUE);
  if (!(stats?.isSymbolicLink() ?? false)) {
    return current;
  }
  const link: string = await fs.readlink(current);
  return await resolveDanglingStep(
    request,
    path.resolve(path.dirname(current), link),
    depth + ONE,
  );
};
const resolveDangling = async (request: DanglingRequest): Promise<string> => await resolveDanglingStep(
  request,
  request.start,
  ZERO,
);

/**
 * Print the canonical path, resolving a dangling tail manually.
 *
 * @param ctx - Run context. @param requested - Requested path. @param full - Resolved path. @returns Canonical path.
 */
const canonicalLink = async ({
  ctx,
  requested,
  full,
}: DeepReadonly<
  Readonly<{
    ctx: RunContext;
    full: string;
    requested: string;
  }>
>): Promise<string> => {
  try {
    return await fs.realpath(full);
  } catch (error: unknown) {
    if (!isMissing(error)) {
      throw fromErrno(error);
    }
  }
  const parent: ResolvedTarget = await ctx.sandbox.resolveParent(requested);
  return await resolveDangling({ requested, start: path.join(parent.full, path.basename(full)) });
};

/**
 * Render one path in the requested readlink mode.
 *
 * @param request - Run context, requested path, resolved path and mode. @returns Rendered path.
 */
export const resolveLink = async ({
  ctx,
  full,
  mode,
  requested,
}: DeepReadonly<LinkRequest>): Promise<string> => {
  if (mode === 'raw') {
    return await rawLink({ full, requested });
  }
  if (mode === 'existing') {
    return await fs.realpath(full).catch((error: unknown): never => {
      if (!isMissing(error)) {
        throw fromErrno(error, 'access');
      }
      throw new FsError(`Not found: "${requested}"`, 'not-found');
    });
  }
  if (mode === 'canonical') {
    return await canonicalLink({
      ctx,
      full,
      requested,
    });
  }
  return (await ctx.sandbox.resolveForCreate(requested)).full;
};
