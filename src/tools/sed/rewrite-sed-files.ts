import * as path from 'node:path';
import { ApplySedCommand } from './apply-sed-command.js';
import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FileStreamWriter } from '@/core/runtime/stream/file-stream-writer.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SedApplying } from './sed-applying.js';
import type { SedFileRewriter } from './sed-file-rewriter.js';
import type { SedRewriteRequest } from './sed-rewrite-request.js';
import type { SedSubstitution } from './sed-substitution.js';
import { SIX } from '@/core/support/numbers/six.js';

const TEMP_PREFIX = '.opencode-sed-';

/** Rewrites resolved files in place with parsed sed substitutions. */
export class RewriteSedFiles implements SedFileRewriter {
  private readonly applier: SedApplying = new ApplySedCommand();

  private readonly bitwise: BitwiseOperations = new IntegerBitwiseOperations();

  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly six: number = SIX;

  private readonly tempPrefix: string = TEMP_PREFIX;

  /** Rewrites every target file sequentially with atomic replacement. */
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

  private async preserveAndRename(
    ctx: Ro<RunContext>,
    target: InputTarget,
    temp: string,
  ): Promise<void> {
    const stats = await this.calls.run(
      async (): Promise<{ readonly mode: number }> => await ctx.runtime.fs.stat(target.full),
    );
    const mode: number = this.bitwise.and(stats.mode, OCTAL_7777);
    await ctx.runtime.fs.chmod(temp, mode).catch((): undefined => NO_VALUE);
    await this.calls.run(
      async (): Promise<void> => {
        await ctx.runtime.fs.rename(temp, target.full);
      },
    );
  }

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

  private tempPath(ctx: Ro<RunContext>, target: InputTarget): string {
    const suffix: string = ctx.runtime.randomBytes(this.six).toString('hex');
    return path.join(path.dirname(target.full), `${this.tempPrefix}${suffix}`);
  }
}
