import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Input as SyncInput } from '@/tools/filesystem/create/sync/input.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_PATHS: readonly string[] = ['.'];

const OPEN_READ = 'r';

/**
 * Handler implementing the `sync` tool.
 */
export class Handler implements ToolHandler<SyncInput> {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Collects the configured value.
   *
   * @param ctx The ctx input.
   * @param requestedPaths The requested paths input.
   * @returns The resulting value.
   */
  private static async collect(ctx: Ro<RunContext>, requestedPaths: readonly string[]): Promise<InputTarget[]> {
    const targets: InputTarget[] = [];
    await ctx.tasks.eachSequential(requestedPaths, async (requested: string): Promise<void> => {
      const target = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
      targets.push({
        full: target.full,
        requested,
        target,
      });
    });
    return targets;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<SyncInput>): Promise<ToolResult> {
    const targets: InputTarget[] = await Handler.collect(ctx, input.paths ?? DEFAULT_PATHS);
    await ctx.permission.assert(targets.map((entry: Ro<InputTarget>) => ({
      boundary: entry.target.full,
      resource: ctx.sandbox.resource(entry.target.full),
      target: entry.target,
    })));
    await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param entry The entry input.
       */
      mapper: async (entry: Ro<InputTarget>): Promise<void> => await this.syncFile(
        ctx.runtime,
        entry.full,
      ),
      signal: ctx.signal,
    });
    return this.results.text('', { synced: targets.length });
  }

  /**
   * Handles the sync file operation.
   *
   * @param runtime The runtime input.
   * @param full The full input.
   */
  private async syncFile(runtime: Ro<Runtime>, full: string): Promise<void> {
    let handle: FileHandle | undefined;
    try {
      handle = await runtime.fs.open(full, OPEN_READ);
      await handle.sync();
    } catch (error: unknown) {
      throw this.errors.from(error);
    } finally {
      if (typeof handle !== 'undefined') {
        await handle.close();
      }
    }
  }
}
