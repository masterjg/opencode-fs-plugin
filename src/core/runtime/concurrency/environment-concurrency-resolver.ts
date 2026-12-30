import * as os from 'node:os';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Resolver as ConcurrencyResolver } from '@/core/runtime/concurrency/resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Resolves concurrency from the runtime environment or available CPU parallelism.
 */
export class EnvironmentConcurrencyResolver implements ConcurrencyResolver {
  private readonly runtime: Runtime;

  /**
   * Creates the environment concurrency resolver instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /**
   * Handles the auto operation.
   *
   * @returns The resulting value.
   */
  public auto(): number {
    const raw: string | undefined = this.runtime.env.OPENCODE_FS_CONCURRENCY;
    if (typeof raw !== 'undefined') {
      const parsed: number = Number(raw);
      if (Number.isInteger(parsed) && parsed > CollectionSizes.empty) {
        return parsed;
      }
    }
    return Math.max(CollectionSizes.single, os.availableParallelism());
  }

  /**
   * Resolves the configured value.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public resolve(value: unknown): number {
    if (typeof value === 'undefined') {
      return this.auto();
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < CollectionSizes.single) {
      throw new FsError('concurrency must be a positive integer.', 'invalid');
    }
    return value;
  }
}
