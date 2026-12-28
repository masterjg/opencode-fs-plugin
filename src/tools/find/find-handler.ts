import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { ApplyFindAction } from './apply-find-action.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { BuildFindPatterns } from './build-find-patterns.js';
import { CheckFindEntry } from './check-find-entry.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FindAction } from './find-action.js';
import type { FindActionApplying } from './find-action-applying.js';
import type { FindDirectoryScanner } from './find-directory-scanner.js';
import type { FindEntry } from './find-entry.js';
import type { FindEntryChecker } from './find-entry-checker.js';
import type { FindEntryRendering } from './find-entry-rendering.js';
import type { FindInput } from './find-input.js';
import type { FindOptions } from './find-options.js';
import type { FindPatternBuilder } from './find-pattern-builder.js';
import type { FindPatterns } from './find-patterns.js';
import type { FindReferenceResolver } from './find-reference-resolver.js';
import type { FindTreeWalker } from './find-tree-walker.js';
import { FormatFindPrintf } from './format-find-printf.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import { MatchFindTime } from './match-find-time.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ParseFindReference } from './parse-find-reference.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { RenderFindEntry } from './render-find-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { ScanFindDirectory } from './scan-find-directory.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WalkFindTree } from './walk-find-tree.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes find scans, printing, and destructive actions. */
export class FindHandler implements ToolHandler<FindInput> {
  private readonly absent: undefined = NO_VALUE;

  private readonly aliases: InputAliasResolving = new AliasInputResolver();

  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly patterns: FindPatternBuilder = new BuildFindPatterns();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /** Runs one find invocation from validation through output or action. */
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
      const actions: FindActionApplying = new ApplyFindAction();
      return await actions.execute(
        ctx,
        input,
        action,
        found,
      );
    }
    const renderer: FindEntryRendering = new RenderFindEntry(new FormatFindPrintf(ctx.runtime));
    const rendered: string[] = await renderer.renderAll(
      ctx,
      found,
      options,
    );
    return this.print(rendered, input);
  }

  /** Rejects invalid action and modifier combinations. */
  private assertCombination(input: Ro<FindInput>, action: FindAction): void {
    if (action !== 'print' && this.hasPrintModifier(input)) {
      throw new FsError('find action delete/trash cannot be combined with printf or print0.', 'invalid');
    }
    if ((input.recursive ?? false) && action !== 'delete') {
      throw new FsError('find recursive requires action: delete.', 'invalid');
    }
  }

  /** Reports whether printf or print0 output modifiers are present. */
  private hasPrintModifier(input: Ro<FindInput>): boolean {
    return input.printf !== this.absent || (input.print0 ?? false);
  }

  /** Formats non-printf output with the requested separator and metadata. */
  private print(rendered: readonly string[], input: Ro<FindInput>): ToolResult {
    if (typeof input.printf !== 'undefined') {
      return this.results.text(rendered.join(''), { found: rendered.length });
    }
    const separator: string = input.print0 ?? false ? '\0' : '\n';
    const content: string = rendered.length === ZERO ? '' : `${rendered.join(separator)}${separator}`;
    return this.results.text(content, { found: rendered.length });
  }

  /** Compiles patterns and resolves file and owner references for one call. */
  private async resolveOptions(ctx: Ro<RunContext>, input: Ro<FindInput>): Promise<FindOptions> {
    const patterns: Ro<FindPatterns> = this.patterns.build(input);
    const metadata: RuntimeFileMetadataReader = new RuntimeFileMetadataReader({
      errors: this.errors,
      runtime: ctx.runtime,
    });
    const times: MatchFindTime = new MatchFindTime(ctx.runtime.now.bind(ctx.runtime));
    const references: FindReferenceResolver = new ParseFindReference({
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

  /** Scans every starting path sequentially and collects matching entries. */
  private async scanRoots(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    paths: readonly string[],
  ): Promise<FindEntry[]> {
    const checker: FindEntryChecker = new CheckFindEntry(ctx.runtime);
    const walker: FindTreeWalker = new WalkFindTree(ctx.runtime, this.errors);
    const scanner: FindDirectoryScanner = new ScanFindDirectory(checker, walker);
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
