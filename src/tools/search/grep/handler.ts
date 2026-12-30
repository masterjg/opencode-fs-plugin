import type { Buf } from '@/core/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { BuildGrepOptions } from '@/tools/search/grep/build-grep-options.js';
import { CollectGrepTargets } from '@/tools/search/grep/collect-grep-targets.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import { InputPolicy as GrepInputPolicy } from '@/tools/search/grep/policy/input-policy.js';
import type { Match as GrepMatch } from '@/tools/search/grep/criteria/match.js';
import type { Options as GrepOptions } from '@/tools/search/grep/options.js';
import type { Target as GrepTarget } from '@/tools/search/grep/target.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/no-value.js';
import { RenderGrepMatch } from '@/tools/search/grep/criteria/render-grep-match.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SearchGrepBuffer } from '@/tools/search/grep/search-grep-buffer.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes grep requests over files, directories, or standard input.
 */
export class Handler implements ToolHandler<GrepInput> {
  private readonly collector: CollectGrepTargets = new CollectGrepTargets();

  private readonly optionsBuilder: BuildGrepOptions = new BuildGrepOptions();

  private readonly policy: GrepInputPolicy = new GrepInputPolicy();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly renderer: RenderGrepMatch = new RenderGrepMatch(new BufferResultFactory());

  private readonly searcher: SearchGrepBuffer = new SearchGrepBuffer();

  /**
   * Executes one grep call and renders matching output lines.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = this.policy.paths(input);
    const targets: GrepTarget[] = await this.collector.collect(
      ctx,
      input,
      paths,
    );
    if (paths.length > CollectionSizes.empty && targets.length === CollectionSizes.empty) {
      return this.renderer.empty();
    }
    if (targets.length === CollectionSizes.empty) {
      return await this.searchStdin(input, io);
    }
    return await this.searchFiles(
      ctx,
      input,
      targets,
    );
  }

  /**
   * Reads one file buffer, hiding read failures under noMessages.
   *
   * @param input The input argument.
   * @param target The target input.
   * @returns The resulting value.
   */
  private async readTarget(input: Ro<GrepInput>, target: Ro<GrepTarget>): Promise<Buf | undefined> {
    try {
      return await this.reader.collect(this.reader.readFiles([target.full]));
    } catch (error: unknown) {
      if (input.noMessages ?? false) {
        return NO_VALUE;
      }
      throw error;
    }
  }

  /**
   * Searches every collected target in bounded parallel order.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param targets The targets input.
   * @returns The resulting value.
   */
  private async searchFiles(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    targets: readonly GrepTarget[],
  ): Promise<ToolResult> {
    const options: GrepOptions = this.optionsBuilder.build(input, this.policy.showName(input, targets.length));
    const results: readonly (GrepMatch | undefined)[] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: GrepTarget): Promise<GrepMatch | undefined> => await this.searchTarget(
        input,
        options,
        target,
      ),
      signal: ctx.signal,
    });
    const lines: string[] = [];
    let matched: boolean = false;
    for (const result of results) {
      if (typeof result === 'undefined') {
        continue;
      }
      lines.push(...result.lines);
      matched ||= result.matched;
    }
    return this.renderer.render(
      lines,
      targets.length,
      matched,
    );
  }

  /**
   * Searches buffered standard input under the standard input label.
   *
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  private async searchStdin(input: Ro<GrepInput>, io: Ro<IO>): Promise<ToolResult> {
    const options: GrepOptions = this.optionsBuilder.build(input, false);
    const data: Buf = await this.reader.collect(this.reader.inputStream([], io.stdin));
    const found: GrepMatch = this.searcher.search(
      '(standard input)',
      data,
      options,
    );
    return this.renderer.render(
      found.lines,
      CollectionSizes.empty,
      found.matched,
    );
  }

  /**
   * Searches one target's buffer under the requested spelling.
   *
   * @param input The input argument.
   * @param options The options input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private async searchTarget(
    input: Ro<GrepInput>,
    options: Ro<GrepOptions>,
    target: Ro<GrepTarget>,
  ): Promise<GrepMatch | undefined> {
    const data: Buf | undefined = await this.readTarget(input, target);
    if (typeof data === 'undefined') {
      return NO_VALUE;
    }
    return this.searcher.search(
      target.requested,
      data,
      options,
    );
  }
}
