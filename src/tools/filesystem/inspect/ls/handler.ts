import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as LsInput } from '@/tools/filesystem/inspect/ls/input.js';
import { ListingService as LsListingService } from '@/tools/filesystem/inspect/ls/listing-service.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_PATH = '.';

/** Handles ls path resolution, permission assertions, and output assembly. */
export class Handler implements ToolHandler<LsInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /** Resolves one requested ls path allowing the sandbox root. */
  private static async resolveTarget(ctx: Ro<RunContext>, requested: string): Promise<ResolvedTarget> {
    const options: Ro<SandboxResolveOptions> = { allowRoot: true };
    return await ctx.sandbox.resolveExisting(requested, options);
  }

  /** Executes one ls request over its requested paths. */
  public async execute(ctx: Ro<RunContext>, input: Ro<LsInput>): Promise<ToolResult> {
    const requestedPaths: readonly string[] = this.aliases.pathsFrom(input) ?? [DEFAULT_PATH];

    const targets: ResolvedTarget[] = await ctx.tasks.map({
      items: requestedPaths,
      mapper: async (requested: string): Promise<ResolvedTarget> => await Handler.resolveTarget(
        ctx,
        requested,
      ),
      signal: ctx.signal,
    });

    const service: LsListingService = new LsListingService(ctx, input);
    if (targets.length > CollectionSizes.empty) {
      const entries: PermissionEntry[] = targets.map(
        (target: ResolvedTarget): PermissionEntry => ({ boundary: target.full, target }),
      );
      await ctx.permission.assert(entries);
    }
    const blocks: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: ResolvedTarget): Promise<string> => await service.listTarget(target),
      signal: ctx.signal,
    });

    const content: string = blocks
      .filter((block: string): boolean => block.length > CollectionSizes.empty)
      .join('\n\n');
    return this.results.text(content, { paths: requestedPaths });
  }
}
