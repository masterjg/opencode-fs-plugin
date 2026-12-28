import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputAliasResolver } from '@/core/input/input-alias-resolver.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/lexical-subpath-checker.js';
import { MetadataCopyPlanValidator } from '@/tools/shared/copy/metadata-copy-plan-validator.js';
import { MvCopyFallback } from './mv-copy-fallback.js';
import type { MvInput } from './mv-input.js';
import type { MvJob } from './mv-job.js';
import type { MvMover } from './mv-mover.js';
import { MvPathMover } from './mv-path-mover.js';
import type { MvPlan } from './mv-plan.js';
import { MvPlanBuilder } from './mv-plan-builder.js';
import type { MvPlanner } from './mv-planner.js';
import type { MvSource } from './mv-source.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/runtime-parent-directory-ensurer.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface MvServices {
  readonly mover: MvMover;
  readonly planner: MvPlanner;
}

/** Handler implementing the `mv` tool. */
export class MvHandler implements ToolHandler<MvInput> {
  private readonly aliases: InputAliasResolver = new AliasInputResolver();

  private readonly results: BufferResultFactory = new BufferResultFactory();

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

  private static report(jobs: Ro<readonly MvJob[]>, moved: readonly string[], verbose: boolean): string {
    if (!verbose) {
      return '';
    }
    return jobs
      .filter((job: Ro<MvJob>): boolean => moved.includes(job.requested))
      .map((job: Ro<MvJob>): string => `'${job.requested}' -> '${job.destination}'`)
      .join('\n');
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<MvInput>): Promise<ToolResult> {
    const requestedSources: readonly string[] = this.aliases.sourcesFrom(input);
    if (requestedSources.length === ZERO) {
      throw new FsError('mv needs sources: [...]', 'invalid');
    }
    const services: MvServices = MvHandler.createServices(ctx.runtime);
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
      MvHandler.report(
        plan.jobs,
        moved,
        input.verbose ?? false,
      ),
      { moved: moved.length },
    );
  }
}
