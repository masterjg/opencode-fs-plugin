import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  destinationDirectory,
  joinDestination,
  type ResolvedSource,
  resolveSource,
  sameInode,
} from './cp.js';
import {
  isSubpath,
  optionalLstat,
  symlinkReferent,
} from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

/** Resolved source entry with its referent. */
export interface SourceEntry {
  referent: { dev: number; ino: number } | undefined;
  requested: string;
  stats: Stats | BigIntStats;
  target: ResolvedTarget;
}

/** Planned move job. */
export type Job = SourceEntry & { destination: string };

/**
 * Rejects a source that resolves to the destination file itself.
 *
 * @param job - Planned job.
 * @returns Resolves when the paths differ.
 */
const assertNotReferent = async (job: DeepReadonly<Job>): Promise<void> => {
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  const referent: { dev: number; ino: number } | undefined = job.referent;
  if (typeof referent === 'undefined' || typeof destinationStats === 'undefined') {
    return;
  }
  if (!sameInode(
    destinationStats,
    referent.dev,
    referent.ino,
  )) {
    return;
  }
  throw new FsError(`"${job.requested}" refers to the destination file itself.`, 'invalid');
};

/**
 * Rejects self-moves, moves into a subdirectory, and referent collisions.
 *
 * @param jobs - Planned jobs.
 * @returns Resolves once every job is valid.
 */
const validateJobs = async (jobs: DeepReadonly<Job[]>): Promise<void> => {
  await eachSequential(jobs, async (job): Promise<void> => {
    if (job.target.full === job.destination) {
      throw new FsError(`"${job.requested}" and destination are the same file.`, 'invalid');
    }
    if (job.stats.isDirectory() && isSubpath(job.target.full, job.destination)) {
      throw new FsError(`Cannot move a directory into itself: "${job.requested}".`, 'invalid');
    }
    await assertNotReferent(job);
  });
};

/**
 * Gates read access to every source and write access to every destination.
 *
 * @param ctx - Run context.
 * @param jobs - Planned jobs.
 * @returns Resolves once the gate passes.
 */
const assertJobAccess = async (ctx: DeepReadonly<RunContext>, jobs: DeepReadonly<Job[]>): Promise<void> => {
  const entries: { boundary: string; target: ResolvedTarget }[] = jobs.map(
    (job: DeepReadonly<Job>): { boundary: string; target: ResolvedTarget } => ({
      boundary: job.stats.isDirectory() ? job.target.full : path.dirname(job.target.full),
      target: job.target,
    }),
  );
  await eachSequential(jobs, async (job): Promise<void> => {
    const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(job.destination);
    entries.push({ boundary: path.dirname(target.full), target });
  });
  await ctx.permission.assert(entries);
};

/**
 * Resolve all requested move sources.
 *
 * @param ctx - Run context.
 * @param requestedSources - Requested source paths.
 * @returns Resolved source entries in request order.
 */
export const collectSources = async (
  ctx: DeepReadonly<RunContext>,
  requestedSources: readonly string[],
): Promise<SourceEntry[]> => {
  const sources: SourceEntry[] = [];
  await eachSequential(requestedSources, async (requested): Promise<void> => {
    const { target, stats }: ResolvedSource = await resolveSource(
      ctx,
      requested,
      false,
    );
    ctx.sandbox.assertSafeToDelete(target.full);
    sources.push({
      referent: await symlinkReferent(ctx, requested),
      requested,
      stats,
      target,
    });
  });
  return sources;
};

/**
 * Plan and validate every move destination.
 *
 * @param ctx - Run context.
 * @param sources - Resolved source entries.
 * @param destination - Requested destination path.
 * @returns Planned jobs.
 */
export const planJobs = async (
  ctx: DeepReadonly<RunContext>,
  sources: DeepReadonly<SourceEntry[]>,
  destination: string,
): Promise<Job[]> => {
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
  const joinInto: boolean = await destinationDirectory(destTarget.full, sources.length) || sources.length > ONE;
  const jobs: Job[] = sources.map((source: DeepReadonly<SourceEntry>): Job => ({
    ...source,
    destination: joinInto ? joinDestination(destTarget.full, source.requested) : destTarget.full,
  }));
  await validateJobs(jobs);
  await assertJobAccess(ctx, jobs);
  return jobs;
};

/**
 * Render the verbose move report.
 *
 * @param jobs - Planned jobs.
 * @param moved - Moved source paths.
 * @param verbose - Whether the report is enabled.
 * @returns Report lines.
 */
export const verboseOutput = (jobs: DeepReadonly<Job[]>, moved: DeepReadonly<string[]>, verbose: boolean): string => {
  if (!verbose) {
    return '';
  }
  return jobs
    .filter((job: DeepReadonly<Job>): boolean => moved.includes(job.requested))
    .map((job: DeepReadonly<Job>): string => `'${job.requested}' -> '${job.destination}'`)
    .join('\n');
};
