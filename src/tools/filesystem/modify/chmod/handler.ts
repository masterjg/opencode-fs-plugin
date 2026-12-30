import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as ChmodInput } from '@/tools/filesystem/modify/chmod/input.js';
import { ModeApplier as ChmodModeApplier } from '@/tools/filesystem/modify/chmod/mode-applier.js';
import { ModeResolver as ChmodModeResolver } from '@/tools/filesystem/modify/chmod/mode-resolver.js';
import type { Target as ChmodTarget } from '@/tools/filesystem/modify/chmod/target.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface ChmodTools {
  readonly applier: ChmodModeApplier;
  readonly referenceMode: number | undefined;
  readonly resolver: ChmodModeResolver;
}

/**
 * Handler implementing the `chmod` tool.
 */
export class Handler implements ToolHandler<ChmodInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Applies the targets.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param tools The tools input.
   * @param targets The targets input.
   * @returns The resulting value.
   */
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

  /**
   * Asserts the permissions.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   */
  private static async assertPermissions(ctx: Ro<RunContext>, targets: readonly ChmodTarget[]): Promise<void> {
    await ctx.permission.assert(targets.map((entry: Ro<ChmodTarget>) => ({
      boundary: ctx.sandbox.boundaryFor(entry.target.full, entry.directory ? 'directory' : 'file'),
      target: entry.target,
    })));
  }

  /**
   * Processes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @param tools The tools input.
   * @returns The resulting value.
   */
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
      await Handler.assertPermissions(ctx, targets);
      return await Handler.applyTargets(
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

  /**
   * Reports the configured value.
   *
   * @param changed The changed input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static report(changed: readonly string[], input: Ro<ChmodInput>): string {
    if (!(input.verbose ?? false) && !(input.changes ?? false)) {
      return '';
    }
    return changed.map((item: string): string => `mode of '${item}' changed`).join('\n');
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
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
      changed.push(...await Handler.process(
        ctx,
        input,
        requested,
        tools,
      ));
    });
    return this.results.text(Handler.report(changed, input), { changed });
  }
}
