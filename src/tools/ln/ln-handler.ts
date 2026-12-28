import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { LinkCreator } from './link-creator.js';
import { LinkInstaller } from './link-installer.js';
import { LinkPathResolver } from './link-path-resolver.js';
import type { LinkTargetResolver } from './link-target-resolver.js';
import type { LnInput } from './ln-input.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Handler implementing the `ln` tool. */
export class LnHandler implements ToolHandler<LnInput> {
  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private static report(created: readonly string[], verbose: boolean = true): string {
    return verbose
      ? created.map((item: string): string => `'${item}' created`).join('\n')
      : '';
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<LnInput>): Promise<ToolResult> {
    const sourcePaths: readonly string[] = this.aliases.sourcesFrom(input);
    if (sourcePaths.length === ZERO) {
      throw new FsError('ln needs sources: [...]', 'invalid');
    }
    const destTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const resolver: LinkTargetResolver = new LinkPathResolver(ctx.runtime);
    const destIsDirectory: boolean = await resolver.isDirectory(destTarget.full);
    if (sourcePaths.length > ONE && !destIsDirectory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    const joinInto: boolean = destIsDirectory || sourcePaths.length > ONE;
    const creator: LinkCreator = new LinkInstaller(ctx.runtime, resolver);
    const created: string[] = await creator.createAll({
      ctx,
      destFull: destTarget.full,
      input,
      joinInto,
      sourcePaths,
    });
    return this.results.text(LnHandler.report(created, input.verbose), { created });
  }
}
