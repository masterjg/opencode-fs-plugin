import * as path from 'node:path';
import type { BigIntStats, Stats } from 'node:fs';
import {
  closedObject,
  copySettings,
  destinationDirectory,
  flagField,
  joinDestination,
  type Limiter,
  mutationTool,
  type ResolvedSource,
  resolveSource,
  sameInode,
  transferFields,
} from './cp.js';
import {
  copyTree,
  ensureParent,
  isSubpath,
  optionalLstat,
  symlinkReferent,
} from '../core/fsutil.js';
import {
  errnoCode,
  fromErrno,
  FsError,
} from '../core/errors.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { createLimiter } from '../core/parallel.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { sourcesFrom } from '../core/aliases.js';

type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  destination: TString;
  force: TOptional<TBoolean>;
  noClobber: TOptional<TBoolean>;
  source: TOptional<TString>;
  sources: TOptional<TArray<TString>>;
  update: TOptional<TBoolean>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  ...transferFields,
  force: flagField('Overwrite existing destinations (`-f`).'),
  noClobber: flagField('Never overwrite (`-n`).'),
  update: flagField('Move only when the source is newer (`-u`).'),
  verbose: flagField('Report moved paths (`-v`).'),
});
interface SourceEntry {
  referent: { dev: number; ino: number } | undefined;
  requested: string;
  stats: Stats | BigIntStats;
  target: ResolvedTarget;
}

type Job = SourceEntry & { destination: string };

/** One planned job together with its shared move context. */
interface MoveStep {
  readonly ctx: RunContext;
  readonly job: Job;
  readonly settings: { readonly input: DeepReadonly<Input>; readonly limiter: Limiter };
}

/** Rejects a source that resolves to the destination file itself. @param job - Planned job. @returns Resolves when the paths differ. */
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

/** Rejects self-moves, moves into a subdirectory, and referent collisions. @param jobs - Planned jobs. @returns Resolves once every job is valid. */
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

/** Gates read access to every source and write access to every destination. @param ctx - Run context. @param jobs - Planned jobs. @returns Resolves once the gate passes. */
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

/** Copies one step and removes the source after a cross-device failure. @param step - One planned move step. @returns Resolves once the destination is complete and the source removed. */
interface CopyOutcome {
  readonly copied: number;
  readonly skipped: number;
}

const copyAcrossDevices = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  limiter: Limiter,
  job: DeepReadonly<Job>,
): Promise<CopyOutcome> => {
  let skipped: number = ZERO;
  const copied: number = await copyTree(job.target.full, job.destination, {
    dereference: false,
    preserve: true,
    recursive: true,
    ...copySettings(
      ctx,
      input,
      limiter,
    ),
    onSkip: (): void => {
      skipped += ONE;
    },
  });
  return { copied, skipped };
};

const crossDevice = async (step: DeepReadonly<MoveStep>): Promise<void> => {
  const { ctx, job } = step;
  const { input, limiter } = step.settings;
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  if (destinationStats?.isSymbolicLink() ?? false) {
    throw new FsError(`Refusing to move across devices onto a symbolic link: "${job.destination}".`, 'invalid');
  }
  const { copied, skipped }: CopyOutcome = await copyAcrossDevices(
    ctx,
    input,
    limiter,
    job,
  );
  if (copied === ZERO) {
    throw new FsError(`Cross-device move did not transfer "${job.requested}"; source preserved.`, 'cross-device');
  }
  if (skipped > ZERO) {
    throw new FsError(
      `Cross-device move left a partial destination at "${job.destination}"; source "${job.requested}" preserved.`,
      'cross-device',
    );
  }
  await fs.rm(job.target.full, { force: true, recursive: true });
};

/** Renames one step; a cross-device failure falls back to copy-then-remove. @param step - One planned move step. @returns Resolves once the source is gone. */
const transfer = async (step: DeepReadonly<MoveStep>): Promise<void> => {
  await fs.rename(step.job.target.full, step.job.destination).catch(async (error: unknown): Promise<void> => {
    if (errnoCode(error) !== 'EXDEV') {
      throw fromErrno(error);
    }
    await crossDevice(step);
  });
};

/** Moves one job unless the clobber rules skip it. @param step - One planned move step. @returns True when the source was moved. */
const moveOne = async (step: DeepReadonly<MoveStep>): Promise<boolean> => {
  const { job, settings } = step;
  const destinationStats: Stats | BigIntStats | undefined = await optionalLstat(job.destination);
  if (typeof destinationStats !== 'undefined') {
    if (settings.input.noClobber ?? false) {
      return false;
    }
    if ((settings.input.update ?? false) && destinationStats.mtimeMs >= job.stats.mtimeMs) {
      return false;
    }
  }
  await ensureParent(job.destination);
  await transfer(step);
  return true;
};

/** Renders the verbose move report. @param jobs - Planned jobs. @param moved - Moved source paths. @param verbose - Whether the report is enabled. @returns Report lines. */
const verboseOutput = (jobs: DeepReadonly<Job[]>, moved: DeepReadonly<string[]>, verbose: boolean): string => {
  if (!verbose) {
    return '';
  }
  return jobs
    .filter((job: DeepReadonly<Job>): boolean => moved.includes(job.requested))
    .map((job: DeepReadonly<Job>): string => `'${job.requested}' -> '${job.destination}'`)
    .join('\n');
};

export const mvTool: ToolSpec<Input> = mutationTool<Input>(
  'mv',
  'Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). Cross-device moves fall back to copy-then-remove.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const requestedSources: readonly string[] = sourcesFrom(input);
    if (requestedSources.length === ZERO) {
      throw new FsError('mv needs sources: [...]', 'invalid');
    }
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
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const joinInto: boolean = await destinationDirectory(destTarget.full, sources.length) || sources.length > ONE;
    const jobs: Job[] = sources.map((source: DeepReadonly<SourceEntry>): Job => ({
      ...source,
      destination: joinInto ? joinDestination(destTarget.full, source.requested) : destTarget.full,
    }));
    await validateJobs(jobs);
    await assertJobAccess(ctx, jobs);

    const limiter: Limiter = createLimiter(ctx.concurrency);
    const settings: { readonly input: DeepReadonly<Input>; readonly limiter: Limiter } = { input, limiter };
    const moved: string[] = [];
    await eachSequential(jobs, async (job): Promise<void> => {
      if (
        await moveOne({
          ctx,
          job,
          settings,
        })
      ) {
        moved.push(job.requested);
      }
    });
    return textResult(verboseOutput(
      jobs,
      moved,
      input.verbose ?? false,
    ), { moved: moved.length });
  },
);
