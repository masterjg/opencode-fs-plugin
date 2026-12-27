import type { CagedCage } from './caged-cage.js';
import type { CagedPlan } from './caged-plan.js';
import type { CageFactory } from './cage-factory.js';
import type { CageOptionsBuilder } from './cage-options-builder.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PolicyBuilder } from './policy-builder.js';
import type { PolicyDocument } from './policy-document.js';
import type { ProcageApiSource } from './procage-api-source.js';
import type { ProcagePolicy } from './procage-policy.js';
import type { ProxyGapDetector } from './proxy-gap-detector.js';
import { ProxyUnsupportedError } from './proxy-unsupported-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds a procage cage, falling back with a typed error when proxying is unsupported. */
export class CreateCage implements CageFactory {
  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly gapReason: Ro<ProxyGapDetector>;

  private readonly loader: Ro<ProcageApiSource>;

  private readonly options: Ro<CageOptionsBuilder>;

  private readonly policyBuilder: Ro<PolicyBuilder>;

  public constructor(
    loader: Ro<ProcageApiSource>,
    policyBuilder: Ro<PolicyBuilder>,
    options: Ro<CageOptionsBuilder>,
    gapReason: Ro<ProxyGapDetector>,
  ) {
    this.loader = loader;
    this.policyBuilder = policyBuilder;
    this.options = options;
    this.gapReason = gapReason;
  }

  public async create(plan: Ro<CagedPlan>): Promise<CagedCage> {
    const api = await this.loader.load();
    const presetJson: unknown = api.policy.preset('agent_workspace', { workspace: plan.ctx.sandbox.root }).toJSON();
    const doc: PolicyDocument = this.policyBuilder.build(plan.input, presetJson);
    try {
      const base: ProcagePolicy = api.policy.fromJSON(doc);
      const policy: ProcagePolicy = typeof plan.input.network === 'undefined'
        ? base
        : base.withProxy([]);
      return Reflect.construct(api.cage, [policy, this.options.build(plan.input)]);
    } catch (error: unknown) {
      return this.failPolicyBuild(
        error,
        api,
        plan.input,
      );
    }
  }

  private failPolicyBuild(error: unknown, api: unknown, input: Ro<CagedPlan['input']>): never {
    const reason: string | undefined = typeof input.network === 'undefined'
      ? NO_VALUE
      : this.gapReason.reason(error, api);
    if (typeof reason !== 'undefined') {
      throw new ProxyUnsupportedError(reason);
    }
    throw new FsError(`exec policy rejected: ${this.errors.message(error)}`, 'unsupported');
  }
}
