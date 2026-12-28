import { constants as fsConstants, type Stats } from 'node:fs';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimePathOperator } from '@/core/fs/path-tools/runtime-path-operator.js';
import type { TruncateApplier } from './truncate-applier.js';
import type { TruncateInput } from './truncate-input.js';
import { TruncateSizeParser } from './truncate-size-parser.js';
import type { TruncateSizeResolver } from './truncate-size-resolver.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OPEN_FLAGS: number = fsConstants.O_WRONLY + fsConstants.O_NOFOLLOW;

/** Runtime-backed truncate path resolver, sizer, and file operation. */
export class TruncateFileOperator extends RuntimePathOperator implements TruncateApplier {
  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly numbers: Ro<NumericStatConverter>;

  private readonly parser: Ro<TruncateSizeResolver>;

  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.metadata = new RuntimeFileMetadataReader({
      errors: this.errors,
      runtime,
    });
    this.numbers = new NumericStatConverter();
    this.parser = new TruncateSizeParser(new UnicodeTextUtilities(new NamedRegexGroups()));
  }

  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<TruncateInput>,
    referenceSize: number,
    requested: string,
  ): Promise<boolean> {
    const noDereference: boolean = input.noDereference ?? false;
    const prepared = await this.prepare(
      ctx,
      requested,
      noDereference,
      input.noCreate ?? false,
    );
    if (typeof prepared.stats === 'undefined') {
      return false;
    }
    await this.truncate(
      prepared.target.full,
      this.desiredSize(
        prepared.stats,
        referenceSize,
        input,
      ),
      noDereference,
    );
    return true;
  }

  public async referenceSize(ctx: Ro<RunContext>, reference: string): Promise<number> {
    const stats: Stats = await this.metadata.referenceStats(
      ctx.sandbox,
      ctx.permission,
      reference,
    );
    return this.numbers.toNumber(stats.size);
  }

  private desiredSize(stats: Ro<Stats>, referenceSize: number, input: Ro<TruncateInput>): number {
    const desired: number = this.parser.resolve(
      this.numbers.toNumber(stats.size),
      referenceSize,
      input.size,
    );
    if (desired < ZERO) {
      throw new FsError(`Size is negative: ${String(desired)}`, 'invalid');
    }
    return desired;
  }

  private async truncate(full: string, desired: number, noDereference: boolean): Promise<void> {
    try {
      if (!noDereference) {
        await this.runtime.fs.truncate(full, desired);
        return;
      }
      const handle = await this.runtime.fs.open(full, OPEN_FLAGS);
      try {
        await handle.truncate(desired);
      } finally {
        await handle.close();
      }
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
