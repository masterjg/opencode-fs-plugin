import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';

import type { ChmodInput } from './chmod-input.js';
import { ChmodModeApplier } from './chmod-mode-applier.js';
import { ChmodModeResolver } from './chmod-mode-resolver.js';

import type { ChmodTarget } from './chmod-target.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

interface ChmodTools {
  readonly applier: ChmodModeApplier;
  readonly referenceMode: number | undefined;
  readonly resolver: ChmodModeResolver;
}

/** Handler implementing the `chmod` tool. */
export class ChmodHandler implements ToolHandler<ChmodInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  private static async applyTargets(
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
    tools: Ro<ChmodTools>,
    targets: readonly ChmodTarget[],
  ): Promise<string[]> {
    const changed: string[] = [];
    await ctx.tasks.eachSequential(targets, async (entry: Ro<ChmodTarget>): Promise<void> => {
      if (await tools.applier.apply(
        ctx,
        input,
        entry.target,
        tools.referenceMode,
      )) {
        changed.push(entry.target.requested);
      }
    });
    return changed;
  }

  private static async assertPermissions(ctx: Ro<RunContext>, targets: readonly ChmodTarget[]): Promise<void> {
    await ctx.permission.assert(targets.map((entry: Ro<ChmodTarget>) => ({
      boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? 'directory' : 'file'),
      target: entry.target,
    })));
  }

  private static async process(
    ctx: Ro<RunContext>,
    input: Ro<ChmodInput>,
    requested: string,
    tools: Ro<ChmodTools>,
  ): Promise<string[]> {
    try {
      const targets: ChmodTarget[] = await tools.resolver.targets(
        ctx,
        requested,
        input,
      );
      await ChmodHandler.assertPermissions(ctx, targets);
      return await ChmodHandler.applyTargets(
        ctx,
        input,
        tools,
        targets,
      );
    } catch (error: unknown) {
      if (!(input.silent ?? false)) {
        throw error;
      }
      return [];
    }
  }

  private static report(changed: readonly string[], input: Ro<ChmodInput>): string {
    if (!(input.verbose ?? false) && !(input.changes ?? false)) {
      return '';
    }
    return changed.map((item: string): string => `mode of '${item}' changed`).join('\n');
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<ChmodInput>): Promise<ToolResult> {
    if (typeof input.mode === 'undefined' && typeof input.reference === 'undefined') {
      throw new FsError('mode or reference is required.', 'invalid');
    }
    const resolver: ChmodModeResolver = new ChmodModeResolver(ctx.runtime);
    const applier: ChmodModeApplier = new ChmodModeApplier(ctx.runtime);
    const referenceMode: number | undefined = await resolver.referenceMode(ctx, input);
    const changed: string[] = [];
    const tools: Ro<ChmodTools> = {
      applier,
      referenceMode,
      resolver,
    };
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      changed.push(...await ChmodHandler.process(
        ctx,
        input,
        requested,
        tools,
      ));
    });
    return this.results.text(ChmodHandler.report(changed, input), { changed });
  }
}
