import type { DuEntry } from '@/tools/du/du-entry.js';
import type { DuMeasurement } from '@/tools/du/du-measurement.js';
import type { DuMeasurer } from '@/tools/du/du-measurer.js';
import type { DuOptions } from '@/tools/du/du-options.js';
import type { DuUsage } from '@/tools/du/du-usage.js';
import type { DuWalkService } from '@/tools/du/du-walk-service.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { Stats } from 'node:fs';

/** Measures one du root with root statistics, tree walk, and summarize rules. */
export class RootDuMeasurer implements DuMeasurer {
  private readonly numbers: StatNumberConverter;

  private readonly walker: DuWalkService;

  /** Creates a measurer backed by the walker and stat converter. */
  public constructor(walker: DuWalkService, numbers: StatNumberConverter) {
    this.numbers = numbers;
    this.walker = walker;
  }

  /** Measures one resolved root and applies summarize rules. */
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
