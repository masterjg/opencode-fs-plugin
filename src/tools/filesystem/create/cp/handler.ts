import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Flags as CpFlags } from '@/tools/filesystem/create/cp/flags.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import type { JobOutcome as CpJobOutcome } from '@/tools/filesystem/create/cp/job-outcome.js';
import { PathResolver as CpPathResolver } from '@/tools/filesystem/create/cp/path-resolver.js';
import type { Plan as CpPlan } from '@/tools/filesystem/create/cp/plan/plan.js';
import { Builder as CpPlanBuilder } from '@/tools/filesystem/create/cp/plan/builder.js';
import { Executor as CpPlanExecutor } from '@/tools/filesystem/create/cp/plan/executor.js';
import { SourceCopier as CpSourceCopier } from '@/tools/filesystem/create/cp/source-copier.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import { MetadataCopyPlanValidator } from '@/core/fs/copy/entries/metadata-copy-plan-validator.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface CpServices {
  readonly executor: CpPlanExecutor;
  readonly planner: CpPlanBuilder;
  readonly resolver: CpPathResolver;
}

/**
 * Handler implementing the `cp` tool.
 */
export class Handler implements ToolHandler<CpInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the services.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private static createServices(ctx: Ro<RunContext>): CpServices {
    const metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime: ctx.runtime,
    });
    const numbers = new NumericStatConverter();
    const support = new MetadataCopyPlanValidator({ metadata, numbers });
    const subpaths = new LexicalSubpathChecker();
    return {
      executor: new CpPlanExecutor({
        copier: new CpSourceCopier(ctx.runtime),
        metadata,
        subpaths,
        support,
      }),
      planner: new CpPlanBuilder(support),
      resolver: new CpPathResolver({
        aliases: new AliasInputResolver(),
        metadata,
        numbers,
      }),
    };
  }

  /**
   * Reports the configured value.
   *
   * @param outcomes The outcomes input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static report(outcomes: readonly CpJobOutcome[], input: Ro<CpInput>): string {
    if (!(input.verbose ?? false)) {
      return '';
    }
    const lines: string[] = [];
    for (const outcome of outcomes) {
      if (outcome.copied > CollectionSizes.empty) {
        lines.push(`'${outcome.job.source.requested}' -> '${outcome.job.destination.full}'`);
      }
    }
    return lines.join('\n');
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<CpInput>): Promise<ToolResult> {
    const services: CpServices = Handler.createServices(ctx);
    const flags: CpFlags = services.planner.flags(input);
    const sources = await services.resolver.resolve(
      ctx,
      input,
      flags,
    );
    const plan: CpPlan = await services.planner.build(
      ctx,
      input,
      sources,
    );
    const outcomes: CpJobOutcome[] = await services.executor.execute({
      ctx,
      flags,
      input,
      plan,
    });
    const total: number = outcomes.reduce(
      (sum: number, outcome: CpJobOutcome): number => sum + outcome.copied,
      CollectionSizes.empty,
    );
    return this.results.text(Handler.report(outcomes, input), {
      copied: total,
      force: input.force ?? false,
      jobs: plan.jobs.length,
    });
  }
}
