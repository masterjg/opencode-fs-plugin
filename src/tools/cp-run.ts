import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  type CopyFlags,
  type CopyJob,
  copySettings,
  destinationDirectory,
  type DestinationPlan,
  joinDestination,
  type Limiter,
  type PermissionEntry,
  type Referent,
  type ResolvedSource,
  resolveSource,
  sameInode,
  type Source,
} from './cp-paths.js';
import {
  copyTree,
  isSubpath,
  num,
  optionalLstat,
  symlinkReferent,
} from '../core/fsutil.js';
import { createLimiter, mapLimit } from '../core/parallel.js';
import {
  type Input,
  inputSchema,
  mutationTool,
} from './cp-schema.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { sourcesFrom } from '../core/aliases.js';

/** @param input - @returns */
const flagValue = (value: boolean | undefined): boolean => value ?? false;

const copyFlags = (input: DeepReadonly<Input>): CopyFlags => {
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

/** @param jobs - @returns */
const assertJobsSafe = async (jobs: DeepReadonly<readonly CopyJob[]>): Promise<void> => {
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

/** @param ctx - @param sources - @param jobs - @param dereference - @returns */
const permissionEntries = async (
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

/** @param jobs - @param input - @returns */
const verboseReport = (jobs: DeepReadonly<readonly CopyJob[]>, input: DeepReadonly<Input>): string => {
  if (!(input.verbose ?? false)) {
    return '';
  }
  return jobs
    .map((job: DeepReadonly<CopyJob>): string => `'${job.source.requested}' -> '${job.destination.full}'`)
    .join('\n');
};
const resolveSources = async (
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

const destinationCandidate = (plan: DeepReadonly<DestinationPlan>, source: DeepReadonly<Source>): string => {
  if (plan.directory || plan.multiple) {
    return joinDestination(plan.full, source.requested);
  }
  return plan.noClobber || source.isSymlink ? plan.unfollowed : plan.full;
};

const planJob = async (
  ctx: DeepReadonly<RunContext>,
  plan: DeepReadonly<DestinationPlan>,
  source: DeepReadonly<Source>,
): Promise<CopyJob> => {
  const unfollowed: boolean = plan.noClobber || source.isSymlink;
  const destination: ResolvedTarget = unfollowed
    ? await ctx.sandbox.resolveForCreate(destinationCandidate(plan, source))
    : await ctx.sandbox.resolveForWrite(destinationCandidate(plan, source));
  return { destination, source };
};

const planCopies = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  sources: DeepReadonly<readonly Source[]>,
): Promise<CopyJob[]> => {
  const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
  const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
  const directory: boolean = await destinationDirectory(destinationTarget.full, sources.length);
  const plan: DestinationPlan = {
    directory,
    full: destinationTarget.full,
    multiple: sources.length > ONE,
    noClobber: input.noClobber ?? false,
    unfollowed: unfollowedTarget.full,
  };
  return await mapLimit(
    sources,
    ctx.concurrency,
    async (source: DeepReadonly<Source>): Promise<CopyJob> => await planJob(
      ctx,
      plan,
      source,
    ),
    ctx.signal,
  );
};

const executeCopies = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  flags: DeepReadonly<CopyFlags>,
  jobs: DeepReadonly<readonly CopyJob[]>,
): Promise<number[]> => {
  const limiter: Limiter = createLimiter(ctx.concurrency);
  return await mapLimit(
    jobs,
    ctx.concurrency,
    async (job: DeepReadonly<CopyJob>): Promise<number> =>
      await copyTree(job.source.full, job.destination.full, {
        dereference: flags.dereference,
        preserve: flags.preserve,
        recursive: flags.recursive,
        ...copySettings(
          ctx,
          input,
          limiter,
        ),
      }),
    ctx.signal,
  );
};

const runCp = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const flags: CopyFlags = copyFlags(input);
  const sources: Source[] = await resolveSources(
    ctx,
    input,
    flags,
  );
  const jobs: CopyJob[] = await planCopies(
    ctx,
    input,
    sources,
  );
  await assertJobsSafe(jobs);
  await ctx.permission.assert(await permissionEntries(
    ctx,
    sources,
    jobs,
    flags.dereference,
  ));
  const copied: number[] = await executeCopies(
    ctx,
    input,
    flags,
    jobs,
  );
  const total: number = copied.reduce((sum: number, value: number): number => sum + value, ZERO);
  return textResult(verboseReport(jobs, input), {
    copied: total,
    force: input.force ?? false,
    jobs: jobs.length,
  });
};

export const cpTool: ToolSpec<Input> = mutationTool(
  'cp',
  'Copy files and directories with Linux `cp` semantics (`-r`, `-a`, `-f`, `-n`, `-u`, `-p`, `-L`, `-v`). Multiple sources require a directory destination.',
  inputSchema,
  runCp,
);
