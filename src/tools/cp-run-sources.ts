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
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import type { Input } from './cp-schema.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import { sourcesFrom } from '../core/aliases.js';
import { ZERO } from '../core/numbers.js';

/** @param input - @returns */
const flagValue = (value: boolean | undefined): boolean => value ?? false;

/**
 * Resolves cp flags from the parsed input.
 *
 * @param input - Parsed cp input.
 * @returns Effective copy flags.
 */
export const copyFlags = (input: DeepReadonly<Input>): CopyFlags => {
  if (flagValue(input.archive)) {
    return {
      dereference: false,
      preserve: true,
      recursive: true,
    };
  }
  return {
    dereference: flagValue(input.dereference),
    preserve: flagValue(input.preserve),
    recursive: flagValue(input.recursive),
  };
};

/** @param ctx - @param request - @returns */
const sourceFor = async (
  ctx: DeepReadonly<RunContext>,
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
    dev: num(stats.dev),
    full: target.full,
    ino: num(stats.ino),
    isDirectory: stats.isDirectory(),
    isSymlink,
    referent,
    requested,
  };
};

/** @param job - */
const assertNotSelf = (job: DeepReadonly<CopyJob>): void => {
  if (job.source.full === job.destination.full) {
    throw new FsError(`"${job.source.requested}" and destination are the same file.`, 'invalid');
  }
  if (job.source.isDirectory && isSubpath(job.source.full, job.destination.full)) {
    throw new FsError(`Cannot copy a directory into itself: "${job.source.requested}".`, 'invalid');
  }
};

/**
 * Rejects self-copies and copies into nested directories.
 *
 * @param jobs - Planned jobs.
 * @returns Nothing.
 */
export const assertJobsSafe = async (jobs: DeepReadonly<readonly CopyJob[]>): Promise<void> => {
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

/**
 * Builds permission entries for sources and destinations.
 *
 * @param ctx - Run context.
 * @param sources - Resolved sources.
 * @param jobs - Planned jobs.
 * @param dereference - Whether symlinks are followed.
 * @returns Permission entries.
 */
export const permissionEntries = async (
  ctx: DeepReadonly<RunContext>,
  sources: DeepReadonly<readonly Source[]>,
  jobs: DeepReadonly<readonly CopyJob[]>,
  dereference: boolean,
): Promise<PermissionEntry[]> => {
  const entries: PermissionEntry[] = [];
  await eachSequential(sources, async (source): Promise<void> => {
    const target: ResolvedTarget = dereference
      ? await ctx.sandbox.resolveFollow(source.requested)
      : await ctx.sandbox.resolveExisting(source.requested);
    entries.push({
      boundary: source.isDirectory ? target.full : path.dirname(target.full),
      target,
    });
  });
  for (const job of jobs) {
    entries.push({ boundary: path.dirname(job.destination.full), target: job.destination });
  }
  return entries;
};

/**
 * Renders verbose copy paths.
 *
 * @param jobs - Planned jobs.
 * @param input - Parsed cp input.
 * @returns The verbose report.
 */
export const verboseReport = (jobs: DeepReadonly<readonly CopyJob[]>, input: DeepReadonly<Input>): string => {
  if (!(input.verbose ?? false)) {
    return '';
  }
  return jobs
    .map((job: DeepReadonly<CopyJob>): string => `'${job.source.requested}' -> '${job.destination.full}'`)
    .join('\n');
};

/**
 * Resolves all requested cp sources.
 *
 * @param ctx - Run context.
 * @param input - Parsed cp input.
 * @param flags - Effective copy flags.
 * @returns Source records in request order.
 */
export const resolveSources = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  flags: DeepReadonly<CopyFlags>,
): Promise<Source[]> => {
  const requestedSources: string[] = sourcesFrom(input);
  if (requestedSources.length === ZERO) {
    throw new FsError('cp needs sources: [...]', 'invalid');
  }
  const sources: Source[] = [];
  await eachSequential(requestedSources, async (requested): Promise<void> => {
    sources.push(await sourceFor(ctx, { flags, requested }));
  });
  return sources;
};
