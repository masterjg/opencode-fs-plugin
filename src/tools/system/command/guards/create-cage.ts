import type { Policy as BuildPolicy } from '@/tools/system/command/build/policy.js';
import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import type { Factory as CageFactory } from '@/tools/system/command/cage/factory.js';
import type { OptionsFor as CageOptionsFor } from '@/tools/system/command/cage/options-for.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ApiSource as ProcageApiSource } from '@/tools/system/command/procage/api-source.js';
import type { Policy as ProcagePolicy } from '@/tools/system/command/procage/policy/policy.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { GapDetector as ProxyGapDetector } from '@/tools/system/command/proxy/gap-detector.js';
import { UnsupportedError as ProxyUnsupportedError } from '@/tools/system/command/proxy/unsupported-error.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds a procage cage, falling back with a typed error when proxying is unsupported.
 */
export class CreateCage implements CageFactory {
  private readonly collaborators: {
    readonly gapReason: Ro<ProxyGapDetector>;
    readonly loader: Ro<ProcageApiSource>;
    readonly options: CageOptionsFor;
    readonly policyBuilder: BuildPolicy;
  };

  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  /**
   * Creates the create cage instance.
   *
   * @param loader The loader input.
   * @param policyBuilder The policy builder input.
   * @param options The options input.
   * @param gapReason The gap reason input.
   */
  public constructor(
    loader: Ro<ProcageApiSource>,
    policyBuilder: BuildPolicy,
    options: CageOptionsFor,
    gapReason: Ro<ProxyGapDetector>,
  ) {
    const collaborators = {
      gapReason,
      loader,
      options,
      policyBuilder,
    };
    this.collaborators = collaborators;
  }

  /**
   * Creates the configured value.
   *
   * @param plan The plan input.
   * @returns The resulting value.
   */
  public async create(plan: Ro<CagedPlan>): Promise<CagedCage> {
    const api = await this.collaborators.loader.load();
    const presetJson: unknown = api.policy.preset('agent_workspace', { workspace: plan.ctx.sandbox.root }).toJSON();
    const doc: ProcagePolicyDocument = this.collaborators.policyBuilder.build(plan.input, presetJson);
    try {
      const base: ProcagePolicy = api.policy.fromJSON(doc);
      const policy: ProcagePolicy = typeof plan.input.network === 'undefined'
        ? base
        : base.withProxy([]);
      return api.cage(policy, this.collaborators.options.build(plan.input));
    } catch (error: unknown) {
      return this.failPolicyBuild(
        error,
        api,
        plan.input,
      );
    }
  }

  /**
   * Handles the fail policy build operation.
   *
   * @param error The error input.
   * @param api The api input.
   * @param input The input argument.
   */
  private failPolicyBuild(error: unknown, api: unknown, input: Ro<CagedPlan['input']>): never {
    const reason: string | undefined = typeof input.network === 'undefined'
      ? NO_VALUE
      : this.collaborators.gapReason.reason(error, api);
    if (typeof reason !== 'undefined') {
      throw new ProxyUnsupportedError(reason);
    }
    throw new FsError(`exec policy rejected: ${this.errors.message(error)}`, 'unsupported');
  }
}
