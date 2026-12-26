import * as path from 'node:path';
import type { Ctx, RunContext } from '../core/types.js';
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
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { realpathOr } from '../core/fsutil-paths.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';

export type Mode = 'raw' | 'canonical' | 'existing' | 'missing';
type LinkRequest = { readonly ctx: RunContext; readonly full: string }
  & { readonly mode: Mode; readonly requested: string };
export const resolveRequested = async (
  ctx: Ctx,
  { requested, mode }: Ro<{ mode: Mode; requested: string }>,
): Promise<ResolvedTarget> => {
  if (mode === 'missing') {
    return await ctx.sandbox.resolveForCreate(requested);
  }
  return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
};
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
interface DanglingRequest {
  readonly requested: string;
  readonly start: string;
}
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
const canonicalLink = async (request: Ro<
  Readonly<{
    ctx: RunContext;
    full: string;
    requested: string;
  }>
>): Promise<string> => {
  const { ctx, requested } = request;
  const { full } = request;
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
export const resolveLink = async (request: Ro<LinkRequest>): Promise<string> => {
  const { ctx, full } = request;
  const { mode, requested } = request;
  if (mode === 'raw') {
    return await rawLink({ full, requested });
  }
  if (mode === 'existing') {
    return await realpathOr(full, (): FsError => new FsError(`Not found: "${requested}"`, 'not-found'));
  }
  if (mode === 'canonical') {
    return await canonicalLink({ ...{ ctx, full }, ...{ requested } });
  }
  return (await ctx.sandbox.resolveForCreate(requested)).full;
};
