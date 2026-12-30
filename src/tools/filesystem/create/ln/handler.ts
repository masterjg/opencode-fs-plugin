import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import { Installer as LinkInstaller } from '@/tools/filesystem/create/ln/link/installer.js';
import { PathResolver as LinkPathResolver } from '@/tools/filesystem/create/ln/link/path-resolver.js';
import type { Input as LnInput } from '@/tools/filesystem/create/ln/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `ln` tool.
 */
export class Handler implements ToolHandler<LnInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Reports the configured value.
   *
   * @param created The created input.
   * @param verbose The verbose input.
   * @returns The resulting value.
   */
  private static report(created: readonly string[], verbose: boolean = false): string {
    return verbose
      ? created.map((item: string): string => `'${item}' created`).join('\n')
      : '';
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<LnInput>): Promise<ToolResult> {
    const sourcePaths: readonly string[] = this.aliases.sourcesFrom(input);
    if (sourcePaths.length === CollectionSizes.empty) {
      throw new FsError('ln needs sources: [...]', 'invalid');
    }
    const destTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const resolver: LinkPathResolver = new LinkPathResolver(ctx.runtime);
    const destIsDirectory: boolean = await resolver.isDirectory(destTarget.full);
    if (sourcePaths.length > CollectionSizes.single && !destIsDirectory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    const joinInto: boolean = destIsDirectory || sourcePaths.length > CollectionSizes.single;
    const creator: LinkInstaller = new LinkInstaller(ctx.runtime, resolver);
    const created: string[] = await creator.createAll({
      ctx,
      destFull: destTarget.full,
      input,
      joinInto,
      sourcePaths,
    });
    return this.results.text(Handler.report(created, input.verbose), { created });
  }
}
