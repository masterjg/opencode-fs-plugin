import * as path from 'node:path';
import { ApplySedCommand } from '@/tools/text/transform/sed/apply-sed-command.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { FileStreamWriter } from '@/core/runtime/stream/file-stream-writer.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { RewriteRequest as SedRewriteRequest } from '@/tools/text/transform/sed/rewrite-request.js';
import type { Substitution as SedSubstitution } from '@/tools/text/transform/sed/substitution.js';

const TEMP_PREFIX = '.opencode-sed-';

const TEMP_SUFFIX_BYTES = 6;

/**
 * Rewrites resolved files in place with parsed sed substitutions.
 */
export class RewriteSedFiles {
  private readonly applier: ApplySedCommand = new ApplySedCommand();

  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly tempPrefix: string = TEMP_PREFIX;

  /**
   * Rewrites every target file sequentially with atomic replacement.
   *
   * @param request The request input.
   */
  public async rewrite(request: Ro<SedRewriteRequest>): Promise<void> {
    const {
      ctx,
      quiet,
      substitutions,
      targets,
    } = request;
    await ctx.tasks.eachSequential(targets, async (target: InputTarget): Promise<void> => {
      await this.rewriteOne(
        ctx,
        target,
        substitutions,
        quiet,
      );
    });
  }

  /**
   * Handles the preserve and rename operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param temp The temp input.
   */
  private async preserveAndRename(
    ctx: Ro<RunContext>,
    target: InputTarget,
    temp: string,
  ): Promise<void> {
    const stats = await this.calls.run(
      async (): Promise<{ readonly mode: number }> => await ctx.runtime.fs.stat(target.full),
    );
    const mode: number = this.bitwise.and(stats.mode, FileModeMasks.fullPermissions);
    await ctx.runtime.fs.chmod(temp, mode).catch((): undefined => NO_VALUE);
    await this.calls.run(
      async (): Promise<void> => {
        await ctx.runtime.fs.rename(temp, target.full);
      },
    );
  }

  /**
   * Handles the rewrite one operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param substitutions The substitutions input.
   * @param quiet The quiet input.
   */
  private async rewriteOne(
    ctx: Ro<RunContext>,
    target: InputTarget,
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ): Promise<void> {
    const data: Buffer = await this.calls.run(
      async (): Promise<Buffer> => await ctx.runtime.fs.readFile(target.full),
    );
    const transformed: string = this.applier.transform(
      data.toString('utf8'),
      substitutions,
      quiet,
    );
    const temp: string = this.tempPath(ctx, target);
    const writer: FileStreamWriter = new FileStreamWriter(ctx.runtime, this.errors);
    await writer.writeAll(temp, Buffer.from(transformed, 'utf8'));
    await this.preserveAndRename(
      ctx,
      target,
      temp,
    );
  }

  /**
   * Handles the temp path operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private tempPath(ctx: Ro<RunContext>, target: InputTarget): string {
    const suffix: string = ctx.runtime.randomBytes(TEMP_SUFFIX_BYTES).toString('hex');
    return path.join(path.dirname(target.full), `${this.tempPrefix}${suffix}`);
  }
}
