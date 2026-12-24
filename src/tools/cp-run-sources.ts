import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type CopyFlags,
  type CopyJob,
  type PermissionEntry,
  type Referent,
  type ResolvedSource,
  resolveSource,
  sameInode,
  type Source,
} from './cp-paths.js';
import {
  isSubpath,
  num,
  optionalLstat,
  symlinkReferent,
} from '../core/fsutil.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import type { Input } from './cp-schema.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { sourcesFrom } from '../core/aliases.js';
import { ZERO } from '../core/numbers.js';
const flagValue = (value: boolean | undefined): boolean => value ?? false;
export const copyFlags = (input: Ro<Input>): CopyFlags => {
  if (flagValue(input.archive)) {
    return { ...{ dereference: false, preserve: true }, ...{ recursive: true } };
  }
  return {
    ...{ dereference: flagValue(input.dereference), preserve: flagValue(input.preserve) },
    ...{ recursive: flagValue(input.recursive) },
  };
};
const sourceFor = async (
  ctx: Ctx,
  request: { readonly flags: CopyFlags; readonly requested: string },
): Promise<Source> => {
  const { requested, flags } = request;
  const { target, stats }: ResolvedSource = await resolveSource(
    ctx,
    requested,
    flags.dereference,
  );
  if (stats.isDirectory() && !flags.recursive) {
    throw new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file');
  }
  const isSymlink: boolean = !flags.dereference && stats.isSymbolicLink();
  const referent: Referent | undefined = isSymlink ? await symlinkReferent(ctx, requested) : NO_VALUE;
  return {
    ...{ dev: num(stats.dev), full: target.full },
    ...{ ino: num(stats.ino), isDirectory: stats.isDirectory() },
    ...{ isSymlink, referent },
    ...{ requested },
  };
};
const assertNotSelf = (job: Ro<CopyJob>): void => {
  if (job.source.full === job.destination.full) {
    throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
  }
  if (job.source.isDirectory && isSubpath(job.source.full, job.destination.full)) {
    throw new FsError(`Cannot copy a directory into itself: "${job.source.requested}".`, 'invalid');
  }
};
export const assertJobsSafe = async (jobs: Ro<readonly CopyJob[]>): Promise<void> => {
  await eachSequential(jobs, async (job): Promise<void> => {
    assertNotSelf(job);
    const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination.full);
    const referent: Referent | undefined = job.source.referent;
    const sameFile: boolean
      = typeof destinationStats !== 'undefined' && sameInode(
        destinationStats,
        job.source.dev,
        job.source.ino,
      );
    if (sameFile) {
      throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
    }
    const sameReferent: boolean
      = typeof referent !== 'undefined'
        && typeof destinationStats !== 'undefined'
        && sameInode(
          destinationStats,
          referent.dev,
          referent.ino,
        );
    if (sameReferent) {
      throw new FsError(`"${job.source.requested}" refers to the destination file itself.`, 'invalid');
    }
  });
};
type SourcesContext = Extract<Ctx, unknown>;
export const permissionEntries = async function permissionEntries(
  ctx: SourcesContext,
  sources: Exclude<Extract<Exclude<Extract<Ro<readonly Source[]>, unknown>, never>, unknown>, never>,
  jobs: Ro<readonly CopyJob[]>,
  dereference: boolean,
): Promise<PermissionEntry[]> {
  const entries: PermissionEntry[] = [];
  await eachSequential(sources, async (source): Promise<void> => {
    const target: ResolvedTarget = dereference
      ? await ctx.sandbox.resolveFollow(source.requested)
      : await ctx.sandbox.resolveExisting(source.requested);
    entries.push({ boundary: source.isDirectory ? target.full : path.dirname(target.full), target });
  });
  for (const job of jobs) {
    entries.push({ boundary: path.dirname(job.destination.full), target: job.destination });
  }
  return entries;
};
export const verboseReport = (jobs: Ro<readonly CopyJob[]>, input: Ro<Input>): string => {
  if (!(input.verbose ?? false)) {
    return '';
  }
  return jobs
    .map((job: Ro<CopyJob>): string => `'${job.source.requested}' -> '${job.destination.full}'`)
    .join('\n');
};
export const resolveSources = async (ctx: Ctx, input: Ro<Input>, flags: Ro<CopyFlags>): Promise<Source[]> => {
  const requestedSources: string[] = sourcesFrom(input);
  if (requestedSources.length === ZERO) {
    throw mk(new FsError('cp needs sources: [...]', 'invalid'), /ml5/u);
  }
  const sources: Source[] = [];
  await eachSequential(requestedSources, async (requested): Promise<void> => {
    sources.push(await sourceFor(ctx, { flags, requested }));
  });
  return sources;
};
