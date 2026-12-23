import type { BigIntStats, Stats } from 'node:fs';
import {
  copySettings,
  type Limiter,
} from './cp.js';
import {
  copyTree,
  ensureParent,
  optionalLstat,
} from '../core/fsutil.js';
import {
  errnoCode,
  fromErrno,
  FsError,
} from '../core/errors.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createLimiter } from '../core/parallel.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { Job } from './mv-plan.js';
import type { RunContext } from '../core/types.js';

/** Move options used while transferring jobs. */
export interface MoveOptions {
  noClobber?: boolean;
  update?: boolean;
}

interface MoveSettings {
  readonly input: DeepReadonly<MoveOptions>;
  readonly limiter: Limiter;
}

interface MoveStep {
  readonly ctx: RunContext;
  readonly job: Job;
  readonly settings: MoveSettings;
}

interface CopyOutcome {
  readonly copied: number;
  readonly skipped: number;
}

/**
 * Copies one step before removing the source after a cross-device move.
 *
 * @param ctx - Run context.
 * @param input - Tool input.
 * @param limiter - Shared syscall limiter.
 * @param job - Planned job.
 * @returns Copy counts.
 */
const copyAcrossDevices = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<MoveOptions>,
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

/**
 * Handles a cross-device move by copying then removing the source.
 *
 * @param step - One planned move step.
 * @returns Resolves once the source is gone.
 */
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

/**
 * Renames one step; a cross-device failure falls back to copy-then-remove.
 *
 * @param step - One planned move step.
 * @returns Resolves once the source is gone.
 */
const transfer = async (step: DeepReadonly<MoveStep>): Promise<void> => {
  await fs.rename(step.job.target.full, step.job.destination).catch(async (error: unknown): Promise<void> => {
    if (errnoCode(error) !== 'EXDEV') {
      throw fromErrno(error);
    }
    await crossDevice(step);
  });
};

/**
 * Moves one job unless the clobber rules skip it.
 *
 * @param step - One planned move step.
 * @returns True when the source was moved.
 */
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

/**
 * Move every planned job and return the moved source paths.
 *
 * @param ctx - Run context.
 * @param jobs - Planned jobs.
 * @param input - Tool input.
 * @returns Moved source paths.
 */
export const runMoves = async (
  ctx: DeepReadonly<RunContext>,
  jobs: DeepReadonly<Job[]>,
  input: DeepReadonly<MoveOptions>,
): Promise<string[]> => {
  const limiter: Limiter = createLimiter(ctx.concurrency);
  const settings: MoveSettings = { input, limiter };
  const moved: string[] = [];
  await eachSequential(jobs, async (job): Promise<void> => {
    if (await moveOne({
      ctx,
      job,
      settings,
    })) {
      moved.push(job.requested);
    }
  });
  return moved;
};
