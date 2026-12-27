import type { BigIntStatsFs, StatsFs } from 'node:fs';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';

/** Formats stat -f filesystem status blocks. */
export class StatFilesystemFormatter {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly numbers: StatNumberConverter = new NumericStatConverter();

  /** Formats one filesystem status block. */
  public async format(runtime: Ro<Runtime>, requested: string, full: string): Promise<string> {
    const stats: StatsFs | BigIntStatsFs = await this.calls.run(
      async (): Promise<StatsFs | BigIntStatsFs> => await runtime.fs.statfs(full),
      'access',
    );
    const type: string = this.numbers.toNumber(stats.type).toString(SIXTEEN);
    const blockSize: string = String(this.numbers.toNumber(stats.bsize));
    const blocks: string = `Blocks: Total: ${String(this.numbers.toNumber(stats.blocks))}`
      + ` Free: ${String(this.numbers.toNumber(stats.bfree))}`
      + ` Available: ${String(this.numbers.toNumber(stats.bavail))}`;
    const inodes: string = `Inodes: Total: ${String(this.numbers.toNumber(stats.files))}`
      + ` Free: ${String(this.numbers.toNumber(stats.ffree))}`;
    return [
      `  File: "${requested}"`,
      `    ID: ${type} Namelen: 255 Type: ${type}`,
      `Block size: ${blockSize}       Fundamental block size: ${blockSize}`,
      blocks,
      inodes,
    ].join('\n');
  }
}
