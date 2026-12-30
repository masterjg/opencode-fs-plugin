import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { SizeFormatter as DfSizeFormatter } from '@/tools/filesystem/inspect/df/size-formatter.js';
import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';
import type { Input as DuInput } from '@/tools/filesystem/inspect/du/input.js';
import type { Measurement as DuMeasurement } from '@/tools/filesystem/inspect/du/measurement.js';
import { OptionResolver as DuOptionResolver } from '@/tools/filesystem/inspect/du/option-resolver.js';
import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import { Walker as DuWalker } from '@/tools/filesystem/inspect/du/walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RootDuMeasurer } from '@/tools/filesystem/inspect/du/root-du-measurer.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_PATH = '.';

/**
 * Executes du requests by measuring roots and formatting usage rows.
 */
export class Handler implements ToolHandler<DuInput> {
  private readonly formats: DfSizeFormatter = new DfSizeFormatter();

  private readonly optionResolver: DuOptionResolver = new DuOptionResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Builds a root measurer backed by the concurrent tree walker.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private static measurer(ctx: Ro<RunContext>): RootDuMeasurer {
    const numbers = new NumericStatConverter();
    const walker = new DuWalker(
      new ConcurrentTreeWalker(
        ctx.runtime,
        new ErrnoErrorNormalizer(),
        new EnvironmentConcurrencyResolver(ctx.runtime),
      ),
      numbers,
    );
    return new RootDuMeasurer(walker, numbers);
  }

  /**
   * Measures all resolved du roots in bounded parallel.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param options The options input.
   * @param measurer The measurer input.
   * @returns The resulting value.
   */
  private static async measureTargets(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    options: Ro<DuOptions>,
    measurer: RootDuMeasurer,
  ): Promise<DuMeasurement[]> {
    return await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: Ro<InputTarget>): Promise<DuMeasurement> => await measurer.measure(
        ctx,
        target,
        options,
      ),
      signal: ctx.signal,
    });
  }

  /**
   * Executes one du request and returns newline-terminated usage rows.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<DuInput>): Promise<ToolResult> {
    const options: DuOptions = this.optionResolver.resolve(input);
    const resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver(options.follow);
    const targets: InputTarget[] = await resolver.resolve(ctx, input.paths ?? [DEFAULT_PATH]);
    const measurer: RootDuMeasurer = Handler.measurer(ctx);
    const measurements: DuMeasurement[] = await Handler.measureTargets(
      ctx,
      targets,
      options,
      measurer,
    );
    const rows: DuEntry[] = measurements.flatMap((item: Ro<DuMeasurement>): readonly DuEntry[] => item.rows);
    const grand: number = measurements.reduce(
      (sum: number, item: Ro<DuMeasurement>): number => sum + item.total,
      CollectionSizes.empty,
    );
    if (options.total) {
      rows.push({ bytes: grand, path: 'total' });
    }
    return this.render(
      rows,
      options,
      grand,
    );
  }

  /**
   * Renders usage rows and total metadata into one result.
   *
   * @param rows The rows input.
   * @param options The options input.
   * @param grand The grand input.
   * @returns The resulting value.
   */
  private render(rows: readonly DuEntry[], options: Ro<DuOptions>, grand: number): ToolResult {
    const lines: string[] = rows.map(
      (row: Ro<DuEntry>): string => `${this.formats.format(row.bytes, options.human)}\t${row.path}`,
    );
    const body: string = lines.join('\n');
    const text: string = body.length > CollectionSizes.empty ? `${body}\n` : '';
    return this.results.text(
      text,
      { total: grand },
      ExitCodes.success,
    );
  }
}
