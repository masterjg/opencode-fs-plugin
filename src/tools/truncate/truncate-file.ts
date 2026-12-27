import { constants as fsConstants, type Stats } from 'node:fs';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FileTargetCreator } from '@/core/fs/paths/file-target-creator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/not-found-tolerant-stats-reader.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeFileTargetCreator } from '@/core/fs/paths/runtime-file-target-creator.js';
import type { TruncateApplier } from './truncate-applier.js';
import type { TruncateInput } from './truncate-input.js';
import { TruncateSizeParser } from './parse-truncate-size.js';
import type { TruncateSizeResolver } from './truncate-size-resolver.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OPEN_FLAGS: number = fsConstants.O_WRONLY + fsConstants.O_NOFOLLOW;

/** Runtime-backed truncate path resolver, sizer, and file operation. */
export class TruncateFileOperator implements TruncateApplier {
  private readonly creator: Ro<FileTargetCreator>;

  private readonly errors: Ro<ErrorNormalizer>;

  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly numbers: Ro<NumericStatConverter>;

  private readonly optional: Ro<NotFoundTolerantStatsReader>;

  private readonly parser: Ro<TruncateSizeResolver>;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.errors = errors;
    this.runtime = runtime;
    this.metadata = new RuntimeFileMetadataReader({
      errors,
      runtime,
    });
    this.numbers = new NumericStatConverter();
    this.optional = new NotFoundTolerantStatsReader();
    this.creator = new RuntimeFileTargetCreator(new ErrorMappingFsCallRunner(errors));
    this.parser = new TruncateSizeParser(new UnicodeTextUtilities(new NamedRegexGroups()));
  }

  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<TruncateInput>,
    referenceSize: number,
    requested: string,
  ): Promise<boolean> {
    const noDereference: boolean = input.noDereference ?? false;
    const target: ResolvedTarget = noDereference
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveForWrite(requested);
    const stats: Stats | undefined = await this.readStats(
      ctx,
      input,
      target,
      requested,
    );
    if (typeof stats === 'undefined') {
      return false;
    }
    await this.truncate(
      target.full,
      this.desiredSize(
        stats,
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

  private async readStats(
    ctx: Ro<RunContext>,
    input: Ro<TruncateInput>,
    target: Ro<ResolvedTarget>,
    requested: string,
  ): Promise<Stats | undefined> {
    let stats: Stats | undefined = await this.optional.read(
      ctx.sandbox,
      target.full,
      requested,
    );
    const kind: 'directory' | 'file' = stats?.isDirectory() ?? false ? 'directory' : 'file';
    await ctx.permission.assert([{
      boundary: ctx.sandbox.boundaryFor(target.full, kind),
      target,
    }]);
    if (typeof stats === 'undefined' && !(input.noCreate ?? false)) {
      stats = await this.creator.create(
        this.runtime,
        ctx.sandbox,
        target.full,
        requested,
      );
    }
    return stats;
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
