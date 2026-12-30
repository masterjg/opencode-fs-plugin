import type { Input as ChmodInput } from '@/tools/filesystem/modify/chmod/input.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed chmod mode computation and quiet application.
 */
export class ModeApplier extends RuntimeService {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly codec: Ro<FileModeCodec>;

  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  /**
   * Creates the mode applier instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.codec = new PosixFileModeCodec(runtime);
  }

  /**
   * Checks the symlink skip condition.
   *
   * @param input The input argument.
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private static isSymlinkSkip(input: Ro<ChmodInput>, stats: Ro<Stats>): boolean {
    return (input.noDereference ?? false) && stats.isSymbolicLink();
  }

  /**
   * Handles the stats operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param target The target input.
   * @returns The resulting value.
   */
  private static async stats(
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
    target: Ro<ResolvedTarget>,
  ): Promise<Stats> {
    return input.noDereference ?? false
      ? await ctx.sandbox.lstat(target.full, target.requested)
      : await ctx.sandbox.stat(target.full, target.requested);
  }

  /**
   * Applies the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param target The target input.
   * @param referenceMode The reference mode input.
   * @returns The resulting value.
   */
  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
    target: Ro<ResolvedTarget>,
    referenceMode: number | undefined,
  ): Promise<boolean> {
    const stats: Stats = await ModeApplier.stats(
      ctx,
      input,
      target,
    );
    if (ModeApplier.isSymlinkSkip(input, stats)) {
      return false;
    }
    return await this.applyMode(
      input,
      target,
      stats,
      referenceMode,
    );
  }

  /**
   * Applies the mode.
   *
   * @param input The input argument.
   * @param target The target input.
   * @param stats The stats input.
   * @param referenceMode The reference mode input.
   * @returns The resulting value.
   */
  private async applyMode(
    input: Ro<ChmodInput>,
    target: Ro<ResolvedTarget>,
    stats: Ro<Stats>,
    referenceMode: number | undefined,
  ): Promise<boolean> {
    const currentMode: number = this.currentMode(stats);
    const nextMode: number = this.nextMode(
      input,
      stats,
      currentMode,
      referenceMode,
    );
    if ((input.changes ?? false) && currentMode === nextMode) {
      return false;
    }
    await this.changeMode(
      target.full,
      nextMode,
      input.silent ?? false,
    );
    return true;
  }

  /**
   * Handles the change mode operation.
   *
   * @param full The full input.
   * @param mode The mode input.
   * @param silent The silent input.
   */
  private async changeMode(full: string, mode: number, silent: boolean): Promise<void> {
    try {
      await this.runtime.fs.chmod(full, mode);
    } catch (error: unknown) {
      if (silent) {
        return;
      }
      throw this.errors.from(error);
    }
  }

  /**
   * Handles the current mode operation.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private currentMode(stats: Ro<Stats>): number {
    return this.bitwise.and(
      this.numbers.toNumber(stats.mode),
      FileModeMasks.fullPermissions,
    );
  }

  /**
   * Handles the next mode operation.
   *
   * @param input The input argument.
   * @param stats The stats input.
   * @param currentMode The current mode input.
   * @param referenceMode The reference mode input.
   * @returns The resulting value.
   */
  private nextMode(
    input: Ro<ChmodInput>,
    stats: Ro<Stats>,
    currentMode: number,
    referenceMode: number | undefined,
  ): number {
    if (typeof referenceMode !== 'undefined') {
      return referenceMode;
    }
    return this.codec.parse(
      String(input.mode),
      currentMode,
      stats.isDirectory(),
    );
  }
}
