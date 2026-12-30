import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { ApplyFindAction } from '@/tools/search/find/traversal/apply-find-action.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { BuildFindPatterns } from '@/tools/search/find/build-find-patterns.js';
import { CheckFindEntry } from '@/tools/search/find/traversal/check-find-entry.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Action as FindAction } from '@/tools/search/find/action.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import { FormatFindPrintf } from '@/tools/search/find/expressions/format-find-printf.js';
import { FsError } from '@/core/errors/fs-error.js';
import { FindTime as MatchFindTime } from '@/tools/search/find/match/find-time.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { ParseFindReference } from '@/tools/search/find/expressions/parse-find-reference.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { RenderFindEntry } from '@/tools/search/find/render-find-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { ScanFindDirectory } from '@/tools/search/find/traversal/scan-find-directory.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WalkFindTree } from '@/tools/search/find/traversal/walk-find-tree.js';

/**
 * Executes find scans, printing, and destructive actions.
 */
export class Handler implements ToolHandler<FindInput> {
  private readonly absent: undefined = NO_VALUE;

  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly patterns: BuildFindPatterns = new BuildFindPatterns();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Runs one find invocation from validation through output or action.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<FindInput>): Promise<ToolResult> {
    const action: FindAction = input.action ?? 'print';
    this.assertCombination(input, action);
    const paths: readonly string[] = this.aliases.pathsFrom(input) ?? ['.'];
    const options: Ro<FindOptions> = await this.resolveOptions(ctx, input);
    const found: FindEntry[] = await this.scanRoots(
      ctx,
      options,
      paths,
    );
    if (action !== 'print') {
      const actions: ApplyFindAction = new ApplyFindAction();
      return await actions.execute(
        ctx,
        input,
        action,
        found,
      );
    }
    const renderer: RenderFindEntry = new RenderFindEntry(new FormatFindPrintf(ctx.runtime));
    const rendered: string[] = await renderer.renderAll(
      ctx,
      found,
      options,
    );
    return this.print(rendered, input);
  }

  /**
   * Rejects invalid action and modifier combinations.
   *
   * @param input The input argument.
   * @param action The action input.
   */
  private assertCombination(input: Ro<FindInput>, action: FindAction): void {
    if (action !== 'print' && this.hasPrintModifier(input)) {
      throw new FsError('find action delete/trash cannot be combined with printf or print0.', 'invalid');
    }
    if ((input.recursive ?? false) && action !== 'delete') {
      throw new FsError('find recursive requires action: delete.', 'invalid');
    }
  }

  /**
   * Reports whether printf or print0 output modifiers are present.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private hasPrintModifier(input: Ro<FindInput>): boolean {
    return input.printf !== this.absent || (input.print0 ?? false);
  }

  /**
   * Formats non-printf output with the requested separator and metadata.
   *
   * @param rendered The rendered input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private print(rendered: readonly string[], input: Ro<FindInput>): ToolResult {
    if (typeof input.printf !== 'undefined') {
      return this.results.text(rendered.join(''), { found: rendered.length });
    }
    const separator: string = input.print0 ?? false ? '\0' : '\n';
    const content: string = rendered.length === CollectionSizes.empty
      ? ''
      : `${rendered.join(separator)}${separator}`;
    return this.results.text(content, { found: rendered.length });
  }

  /**
   * Compiles patterns and resolves file and owner references for one call.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async resolveOptions(ctx: Ro<RunContext>, input: Ro<FindInput>): Promise<FindOptions> {
    const patterns: Ro<FindPatterns> = this.patterns.build(input);
    const metadata: RuntimeFileMetadataReader = new RuntimeFileMetadataReader({
      errors: this.errors,
      runtime: ctx.runtime,
    });
    const times: MatchFindTime = new MatchFindTime(ctx.runtime.now.bind(ctx.runtime));
    const references: ParseFindReference = new ParseFindReference({
      identity: new PasswdGroupIdentityResolver(ctx.runtime),
      metadata,
      numbers: new NumericStatConverter(),
      regexGroups: new NamedRegexGroups(),
      times,
    });
    const resolved: FindPatterns = await references.resolve(
      ctx,
      input,
      patterns,
    );
    return {
      input,
      patterns: resolved,
    };
  }

  /**
   * Scans every starting path sequentially and collects matching entries.
   *
   * @param ctx The ctx input.
   * @param options The options input.
   * @param paths The paths input.
   * @returns The resulting value.
   */
  private async scanRoots(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    paths: readonly string[],
  ): Promise<FindEntry[]> {
    const checker: CheckFindEntry = new CheckFindEntry(ctx.runtime);
    const walker: WalkFindTree = new WalkFindTree(ctx.runtime, this.errors);
    const scanner: ScanFindDirectory = new ScanFindDirectory(checker, walker);
    const found: FindEntry[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      found.push(...await scanner.scan(
        ctx,
        options,
        requested,
      ));
    });
    return found;
  }
}
