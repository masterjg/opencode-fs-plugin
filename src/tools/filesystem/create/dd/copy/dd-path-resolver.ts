import type { Input as DdInput } from '@/tools/filesystem/create/dd/input.js';
import type { Paths as DdPaths } from '@/tools/filesystem/create/dd/paths.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Writer as OutputWriter } from '@/core/fs/output/writer.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeOutputWriterFactory } from '@/core/fs/output/safe-output-writer-factory.js';

/**
 * Resolves dd input paths by following links and output paths by boundary.
 */
export class DdPathResolver {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly factory: SafeOutputWriterFactory = new SafeOutputWriterFactory();

  /**
   * Resolves the paths.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async resolve(ctx: Ro<RunContext>, input: Ro<DdInput>): Promise<DdPaths> {
    const inputPath: string | undefined = typeof input.input === 'undefined'
      ? NO_VALUE
      : await this.resolveFollowed(ctx, input.input);
    const outputPath: string | undefined = typeof input.output === 'undefined'
      ? NO_VALUE
      : await this.resolveOutput(ctx, input.output);
    return {
      ...typeof inputPath === 'undefined' ? {} : { inputPath },
      ...typeof outputPath === 'undefined' ? {} : { outputPath },
    };
  }

  /**
   * Resolves the followed.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  private async resolveFollowed(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const target = await ctx.sandbox.resolveFollow(requested);
    await ctx.permission.assert([{
      boundary: this.boundaryResolver.resolve(target.full),
      target,
    }]);
    return target.full;
  }

  /**
   * Resolves the output.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  private async resolveOutput(ctx: Ro<RunContext>, requested: string): Promise<string> {
    const writer: OutputWriter = this.factory.create(ctx.runtime);
    const target = await writer.resolve(ctx.sandbox, requested);
    await ctx.permission.assert([{
      boundary: writer.boundary(target.full),
      target,
    }]);
    return target.full;
  }
}
