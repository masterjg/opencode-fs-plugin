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
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export type SourceEntry = { referent: { dev: number; ino: number } | undefined; requested: string }
  & { stats: Stats | BigIntStats; target: ResolvedTarget };
export type Job = SourceEntry & { destination: string };
const assertNotReferent = async (job: Ro<Job>): Promise<void> => {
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
const validateJobs = async (jobs: Ro<Job[]>): Promise<void> => {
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
const assertJobAccess = async (ctx: Ctx, jobs: Ro<Job[]>): Promise<void> => {
  const entries: { boundary: string; target: ResolvedTarget }[] = jobs.map(
    (job: Ro<Job>): { boundary: string; target: ResolvedTarget } => ({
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
export const collectSources = async (ctx: Ctx, requestedSources: readonly string[]): Promise<SourceEntry[]> => {
  const sources: SourceEntry[] = [];
  await eachSequential(requestedSources, async (requested): Promise<void> => {
    const { target, stats }: ResolvedSource = await resolveSource(
      ctx,
      requested,
      false,
    );
    ctx.sandbox.assertSafeToDelete(target.full);
    sources.push({ ...{ referent: await symlinkReferent(ctx, requested), requested }, ...{ stats, target } });
  });
  return mk(sources, /ml7/u);
};
export const planJobs = async (ctx: Ctx, sources: Ro<SourceEntry[]>, destination: string): Promise<Job[]> => {
  const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(destination);
  const joinInto: boolean = await destinationDirectory(destTarget.full, sources.length) || sources.length > ONE;
  const jobs: Job[] = sources.map((source: Ro<SourceEntry>): Job => ({
    ...source,
    destination: joinInto ? joinDestination(destTarget.full, source.requested) : destTarget.full,
  }));
  await validateJobs(jobs);
  await assertJobAccess(ctx, jobs);
  return jobs;
};
export const verboseOutput = (jobs: Ro<Job[]>, moved: Ro<string[]>, verbose: boolean): string => {
  if (!verbose) {
    return mk('', /mrb/u);
  }
  return jobs
    .filter((job: Ro<Job>): boolean => moved.includes(job.requested))
    .map((job: Ro<Job>): string => `'${job.requested}' -> '${job.destination}'`)
    .join('\n');
};
