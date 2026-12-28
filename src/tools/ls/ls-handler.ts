import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { LsInput } from './ls-input.js';
import { LsListingService } from './ls-listing-service.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SandboxResolveOptions } from '@/core/sandbox/sandbox-resolve-options.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_PATH = '.';

/** Handles ls path resolution, permission assertions, and output assembly. */
export class LsHandler implements ToolHandler<LsInput> {
  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /** Resolves one requested ls path allowing the sandbox root. */
  private static async resolveTarget(ctx: Ro<RunContext>, requested: string): Promise<ResolvedTarget> {
    const options: Ro<SandboxResolveOptions> = { allowRoot: true };
    return await ctx.sandbox.resolveExisting(requested, options);
  }

  /** Executes one ls request over its requested paths. */
  public async execute(ctx: Ro<RunContext>, input: Ro<LsInput>): Promise<ToolResult> {
    const paths: readonly string[] = this.aliases.pathsFrom(input) ?? [DEFAULT_PATH];
    const targets: ResolvedTarget[] = await ctx.tasks.map({
      items: paths,
      mapper: async (requested: string): Promise<ResolvedTarget> => await LsHandler.resolveTarget(
        ctx,
        requested,
      ),
      signal: ctx.signal,
    });
    if (targets.length > ZERO) {
      const entries: PermissionEntry[] = targets.map(
        (target: ResolvedTarget): PermissionEntry => ({ boundary: target.full, target }),
      );
      await ctx.permission.assert(entries);
    }
    const service: LsListingService = new LsListingService(ctx, input);
    const blocks: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: ResolvedTarget): Promise<string> => await service.listTarget(target),
      signal: ctx.signal,
    });
    const content: string = blocks.filter((block: string): boolean => block.length > ZERO).join('\n\n');
    return this.results.text(content, { paths });
  }
}
