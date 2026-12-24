import type { BigIntStats, Stats } from 'node:fs';
import { copySettings, type Limiter } from './cp.js';
import {
  copyTree,
  ensureParent,
  optionalLstat,
} from '../core/fsutil.js';
import type { Ctx, RunContext } from '../core/types.js';
import {
  errnoCode,
  fromErrno,
  FsError,
} from '../core/errors.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createLimiter } from '../core/parallel.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { Job } from './mv-plan.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
export interface MoveOptions {
  noClobber?: boolean;
  update?: boolean;
}
interface MoveSettings {
  readonly input: Ro<MoveOptions>;
  readonly limiter: Limiter;
}
type MoveStep = { readonly ctx: RunContext; readonly job: Job }
  & { readonly settings: MoveSettings };
interface CopyOutcome {
  readonly copied: number;
  readonly skipped: number;
}
const copyAcrossDevices = async (
  ctx: Ctx,
  input: Ro<MoveOptions>,
  limiter: Exclude<Extract<Limiter, unknown>, never>,
  job: Ro<Job>,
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
const crossDevice = async (step: Ro<MoveStep>): Promise<void> => {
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
const transfer = async (step: Ro<MoveStep>): Promise<void> => {
  await fs.rename(step.job.target.full, step.job.destination).catch(async (error: unknown): Promise<void> => {
    if (errnoCode(error) !== 'EXDEV') {
      throw fromErrno(error);
    }
    await crossDevice(step);
  });
};
const moveOne = async (step: Ro<MoveStep>): Promise<boolean> => {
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
  return mk(true, /mqx/u);
};
export const runMoves = async (ctx: Ctx, jobs: Ro<Job[]>, input: Ro<MoveOptions>): Promise<string[]> => {
  const limiter: Limiter = createLimiter(ctx.concurrency);
  const settings: MoveSettings = { input, limiter };
  const moved: string[] = [];
  await eachSequential(jobs, async (job): Promise<void> => {
    if (await moveOne({ ...{ ctx, job }, ...{ settings } })) {
      moved.push(job.requested);
    }
  });
  return moved;
};
