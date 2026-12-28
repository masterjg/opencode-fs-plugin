import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { BuildGrepOptions } from './build-grep-options.js';
import { CollectGrepTargets } from './collect-grep-targets.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { GrepInput } from './grep-input.js';
import type { GrepMatch } from './grep-match.js';
import type { GrepOptions } from './grep-options.js';
import type { GrepTarget } from './grep-target.js';
import type { GrepTargetCollector } from './grep-target-collector.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { IO } from '@/core/contracts/io.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RenderGrepMatch } from './render-grep-match.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SearchGrepBuffer } from './search-grep-buffer.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes grep requests over files, directories, or standard input. */
export class GrepHandler implements ToolHandler<GrepInput> {
  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly collector: GrepTargetCollector = new CollectGrepTargets();

  private readonly one: number = ONE;

  private readonly optionsBuilder: BuildGrepOptions = new BuildGrepOptions();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly renderer: RenderGrepMatch = new RenderGrepMatch(new BufferResultFactory());

  private readonly searcher: SearchGrepBuffer = new SearchGrepBuffer();

  private readonly zero: number = ZERO;

  /** Executes one grep call and renders matching output lines. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = this.requestedPaths(input);
    const targets: GrepTarget[] = await this.collector.collect(
      ctx,
      input,
      paths,
    );
    if (paths.length > this.zero && targets.length === this.zero) {
      return this.renderer.empty();
    }
    if (targets.length === this.zero) {
      return await this.searchStdin(input, io);
    }
    return await this.searchFiles(
      ctx,
      input,
      targets,
    );
  }

  /** Reads one file buffer, hiding read failures under noMessages. */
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

  /** Resolves requested paths with an empty fallback. */
  private requestedPaths(input: Ro<GrepInput>): readonly string[] {
    return this.aliases.pathsFrom(input) ?? [];
  }

  /** Searches every collected target in bounded parallel order. */
  private async searchFiles(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    targets: readonly GrepTarget[],
  ): Promise<ToolResult> {
    const options: GrepOptions = this.optionsBuilder.build(input, this.showName(input, targets.length));
    const results: readonly (GrepMatch | undefined)[] = await ctx.tasks.map({
      items: targets,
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

  /** Searches buffered standard input under the standard input label. */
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
      this.zero,
      found.matched,
    );
  }

  /** Searches one target's buffer under the requested spelling. */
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

  /** Decides whether output prefixes rows with the target filename. */
  private showName(input: Ro<GrepInput>, targetCount: number): boolean {
    if (input.noFilename ?? false) {
      return false;
    }
    return (input.withFilename ?? false) || targetCount > this.one || (input.recursive ?? false);
  }
}
