import type { ArchiveFileReading } from './archive-file-reading.js';
import type { ArchivePathSeparatorNormalizing } from './archive-path-separator-normalizing.js';
import type { FsErrorNormalizing } from './fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from './fs-error-normalizing-runner.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from './runtime-archive-file-reader.js';
import { SlashPathSeparatorNormalizer } from './slash-path-separator-normalizer.js';
import type { SourceMemberReading } from './source-member-reading.js';
import type { Stats } from 'node:fs';

/** Reads archive source members through shared naming, mode, and I/O services. */
export class NormalizedSourceMemberReader implements SourceMemberReading {
  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly namer: Ro<ArchivePathSeparatorNormalizing> = new SlashPathSeparatorNormalizer();

  public async data(ctx: Ro<RunContext>, full: string): Promise<Buffer> {
    return await this.files.read(ctx, full);
  }

  public async linkname(ctx: Ro<RunContext>, full: string): Promise<string> {
    return await this.fs.run(async (): Promise<string> => await ctx.runtime.fs.readlink(full));
  }

  public mode(stats: Ro<Stats>): number {
    return this.bitwise.and(stats.mode, OCTAL_7777);
  }

  public name(name: string): string {
    return this.namer.name(name);
  }
}
