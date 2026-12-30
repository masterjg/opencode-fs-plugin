import type { Mode as ReadlinkMode } from '@/tools/filesystem/inspect/readlink/mode.js';
import { Target as ReadLinkTarget } from '@/tools/filesystem/inspect/readlink/target.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const MISSING_MODE: ReadlinkMode = 'missing';

/**
 * Resolves readlink request paths and dispatches to the selected mode.
 */
export class Resolver {
  private readonly missingMode: ReadlinkMode = MISSING_MODE;

  private readonly targets: ReadLinkTarget;

  /**
   * Creates the resolver instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.targets = new ReadLinkTarget(runtime);
  }

  /**
   * Handles the requested operation.
   *
   * @param ctx The ctx input.
   * @param mode The mode input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async requested(
    ctx: Ro<RunContext>,
    mode: ReadlinkMode,
    requested: string,
  ): Promise<ResolvedTarget> {
    if (mode === this.missingMode) {
      return await ctx.sandbox.resolveForCreate(requested);
    }
    return await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  }

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param mode The mode input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    target: Ro<ResolvedTarget>,
    mode: ReadlinkMode,
    requested: string,
  ): Promise<string> {
    if (mode === 'raw') {
      return await this.targets.raw(target.full, requested);
    }
    if (mode === 'existing') {
      return await this.targets.existing(target.full, requested);
    }
    if (mode === 'canonical') {
      return await this.targets.canonical(
        ctx,
        target.full,
        requested,
      );
    }
    return (await ctx.sandbox.resolveForCreate(requested)).full;
  }
}
