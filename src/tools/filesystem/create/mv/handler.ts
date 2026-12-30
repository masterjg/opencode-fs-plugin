import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import { MetadataCopyPlanValidator } from '@/core/fs/copy/entries/metadata-copy-plan-validator.js';
import { CopyFallback as MvCopyFallback } from '@/tools/filesystem/create/mv/copy-fallback.js';
import type { Input as MvInput } from '@/tools/filesystem/create/mv/input.js';
import type { Job as MvJob } from '@/tools/filesystem/create/mv/job.js';
import { PathMover as MvPathMover } from '@/tools/filesystem/create/mv/path-mover.js';
import type { Plan as MvPlan } from '@/tools/filesystem/create/mv/plan.js';
import { PlanBuilder as MvPlanBuilder } from '@/tools/filesystem/create/mv/plan-builder.js';
import type { Source as MvSource } from '@/tools/filesystem/create/mv/source.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface MvServices {
  readonly mover: MvPathMover;
  readonly planner: MvPlanBuilder;
}

/**
 * Handler implementing the `mv` tool.
 */
export class Handler implements ToolHandler<MvInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Creates the services.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private static createServices(runtime: Ro<Runtime>): MvServices {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    const metadata = new RuntimeFileMetadataReader({
      errors,
      runtime,
    });
    const calls = new ErrorMappingFsCallRunner(errors);
    return {
      mover: new MvPathMover(
        runtime,
        metadata,
        errors,
        new RuntimeParentDirectoryEnsurer({
          calls,
          runtime,
        }),
        new MvCopyFallback(runtime),
      ),
      planner: new MvPlanBuilder({
        metadata,
        subpaths: new LexicalSubpathChecker(),
        support: new MetadataCopyPlanValidator({
          metadata,
          numbers: new NumericStatConverter(),
        }),
      }),
    };
  }

  /**
   * Reports the configured value.
   *
   * @param jobs The jobs input.
   * @param moved The moved input.
   * @param verbose The verbose input.
   * @returns The resulting value.
   */
  private static report(jobs: Ro<readonly MvJob[]>, moved: readonly string[], verbose: boolean): string {
    if (!verbose) {
      return '';
    }
    return jobs
      .filter((job: Ro<MvJob>): boolean => moved.includes(job.requested))
      .map((job: Ro<MvJob>): string => `'${job.requested}' -> '${job.destination}'`)
      .join('\n');
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<MvInput>): Promise<ToolResult> {
    const requestedSources: readonly string[] = this.aliases.sourcesFrom(input);
    if (requestedSources.length === CollectionSizes.empty) {
      throw new FsError('mv needs sources: [...]', 'invalid');
    }
    const services: MvServices = Handler.createServices(ctx.runtime);
    const sources: MvSource[] = await services.planner.collect(ctx, requestedSources);
    const plan: MvPlan = await services.planner.plan(
      ctx,
      sources,
      input.destination,
    );
    const moved: string[] = await services.mover.moveAll(
      ctx,
      plan.jobs,
      input,
    );
    return this.results.text(
      Handler.report(
        plan.jobs,
        moved,
        input.verbose ?? false,
      ),
      { moved: moved.length },
    );
  }
}
