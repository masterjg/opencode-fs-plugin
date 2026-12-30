import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Measurement as DuMeasurement } from '@/tools/filesystem/inspect/du/measurement.js';
import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import type { Usage as DuUsage } from '@/tools/filesystem/inspect/du/usage.js';
import type { Walker as DuWalker } from '@/tools/filesystem/inspect/du/walker.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/**
 * Measures one du root with root statistics, tree walk, and summarize rules.
 */
export class RootDuMeasurer {
  private readonly numbers: NumericStatConverter;

  private readonly walker: DuWalker;

  /**
   * Creates a measurer backed by the walker and stat converter.
   *
   * @param walker The walker input.
   * @param numbers The numbers input.
   */
  public constructor(walker: DuWalker, numbers: NumericStatConverter) {
    this.numbers = numbers;
    this.walker = walker;
  }

  /**
   * Measures one resolved root and applies summarize rules.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async measure(
    ctx: Ro<RunContext>,
    target: Ro<InputTarget>,
    options: Ro<DuOptions>,
  ): Promise<DuMeasurement> {
    const rootStats: Stats = options.follow
      ? await ctx.sandbox.stat(target.full, target.requested)
      : await ctx.sandbox.lstat(target.full, target.requested);
    const seen: Set<string> = new Set();
    const rootTotal: number = this.walker.usage(rootStats, seen);
    if (!rootStats.isDirectory()) {
      return { rows: [{ bytes: rootTotal, path: target.requested }], total: rootTotal };
    }
    const walked: DuUsage = await this.walker.walk({
      concurrency: ctx.concurrency,
      options,
      root: target.full,
      rootDev: this.numbers.toNumber(rootStats.dev),
      seen,
      signal: ctx.signal,
    });
    const total: number = rootTotal + walked.total;
    const rows: readonly DuEntry[] = options.summarize
      ? [{ bytes: total, path: target.requested }]
      : [...walked.local, { bytes: total, path: target.requested }];
    return { rows, total };
  }
}
