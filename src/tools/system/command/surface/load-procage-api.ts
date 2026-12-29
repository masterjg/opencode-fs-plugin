import type * as Procage from 'procage';
import type { Cage as CagedCage } from '../caged/cage.js';
import type { Options as CageOptions } from '../cage/options.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/support/errors/normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { ApiSource as ProcageApiSource } from '../procage/api-source.js';
import { CageAdapter as ProcageCageAdapter } from '../procage/cage-adapter.js';
import type { Module as ProcageModule } from '../procage/module.js';
import type { Policy as ProcagePolicy } from '../procage/policy/policy.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Lazily imports and caches the procage module API with typed errors. */
export class LoadProcageApi implements ProcageApiSource {
  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly importModule: (() => Promise<ProcageModule>) | undefined;

  private loaded: Promise<ProcageModule> | undefined = NO_VALUE;

  public constructor(importModule?: () => Promise<ProcageModule>) {
    this.importModule = importModule;
  }

  private static async importProcage(): Promise<ProcageModule> {
    const actual: typeof Procage = await import('procage');
    const createCage = (
      policy: ProcagePolicy,
      options: Ro<CageOptions>,
    ): CagedCage => new ProcageCageAdapter(Reflect.construct(actual.Cage, [policy, options]));
    const module: ProcageModule = {
      cage: createCage,
      capabilityGapError: actual.CapabilityGapError,
      policy: {
        fromJSON: document => actual.Policy.fromJSON(document),
        preset: (name, options) => actual.Policy.preset(name, { workspace: options.workspace }),
      },
    };
    return module;
  }

  public async load(): Promise<ProcageModule> {
    try {
      this.loaded ??= (this.importModule ?? LoadProcageApi.importProcage)();
      return await this.loaded;
    } catch (error: unknown) {
      throw new FsError(`exec sandbox is unavailable: ${this.errors.message(error)}`, 'unsupported');
    }
  }
}
