import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/core/archive/members/runtime-archive-file-reader.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import type { Stats } from 'node:fs';

/**
 * Reads archive source members through shared naming, mode, and I/O services.
 */
export class NormalizedSourceMemberReader {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly files: RuntimeArchiveFileReader = new RuntimeArchiveFileReader();

  private readonly fs: FsErrorNormalizingRunner = new FsErrorNormalizingRunner();

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  /**
   * Handles the data operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async data(ctx: Ro<RunContext>, full: string): Promise<Buffer> {
    return await this.files.read(ctx, full);
  }

  /**
   * Handles the linkname operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async linkname(ctx: Ro<RunContext>, full: string): Promise<string> {
    return await this.fs.run(async (): Promise<string> => await ctx.runtime.fs.readlink(full));
  }

  /**
   * Handles the mode operation.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public mode(stats: Ro<Stats>): number {
    return this.bitwise.and(stats.mode, FileModeMasks.fullPermissions);
  }

  /**
   * Handles the name operation.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public name(name: string): string {
    return this.namer.name(name);
  }
}
