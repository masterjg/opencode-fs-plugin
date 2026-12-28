import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CpEntry } from './cp-entry.js';
import type { CpExecution } from './cp-execution.js';
import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import { CpPathResolver } from './cp-path-resolver.js';
import type { CpPlan } from './cp-plan.js';
import { CpPlanBuilder } from './cp-plan-builder.js';
import { CpPlanExecutor } from './cp-plan-executor.js';
import type { CpPlanner } from './cp-planner.js';
import { CpSourceCopier } from './cp-source-copier.js';
import type { CpSourcesResolver } from './cp-sources-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/lexical-subpath-checker.js';
import { MetadataCopyPlanValidator } from '@/tools/shared/copy/metadata-copy-plan-validator.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface CpServices {
  readonly executor: CpExecution;
  readonly planner: CpPlanner;
  readonly resolver: CpSourcesResolver;
}

/** Handler implementing the `cp` tool. */
export class CpHandler implements ToolHandler<CpInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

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

  private static report(plan: Ro<CpPlan>, input: Ro<CpInput>): string {
    if (!(input.verbose ?? false)) {
      return '';
    }
    return plan.jobs
      .map((job: Ro<CpEntry>): string => `'${job.source.requested}' -> '${job.destination.full}'`)
      .join('\n');
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<CpInput>): Promise<ToolResult> {
    const services: CpServices = CpHandler.createServices(ctx);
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
    const copied: number[] = await services.executor.execute({
      ctx,
      flags,
      input,
      plan,
    });
    const total: number = copied.reduce((sum: number, value: number): number => sum + value, ZERO);
    return this.results.text(CpHandler.report(plan, input), {
      copied: total,
      force: input.force ?? false,
      jobs: plan.jobs.length,
    });
  }
}
