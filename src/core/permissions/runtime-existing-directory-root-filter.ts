import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';

/**
 * Filters roots by realpath identity and directory metadata.
 */
export class RuntimeExistingDirectoryRootFilter extends RuntimeService {
  /**
   * Filters the configured value.
   *
   * @param roots The roots input.
   * @param concurrency The concurrency input.
   * @returns The resulting value.
   */
  public async filter(roots: readonly string[], concurrency: number): Promise<readonly string[]> {
    const controller = new BoundedConcurrencyController(concurrency);
    const checks: readonly (readonly [string, boolean])[] = await controller.map({
      items: roots,

      /**
       * Handles the mapper operation.
       *
       * @param root The root input.
       * @returns The resulting value.
       */
      mapper: async (root: string): Promise<readonly [string, boolean]> => await this.check(root),
    });
    return checks
      .filter((entry: readonly [string, boolean]): boolean => entry[SequenceIndexes.next])
      .map((entry: readonly [string, boolean]): string => entry[SequenceIndexes.first]);
  }

  /**
   * Checks the configured value.
   *
   * @param root The root input.
   * @returns The resulting value.
   */
  private async check(root: string): Promise<readonly [string, boolean]> {
    try {
      const real: string = await this.runtime.fs.realpath(root);
      const stats: Stats = await this.runtime.fs.stat(real);
      return [root, real === root && stats.isDirectory()];
    } catch {
      return [root, false];
    }
  }
}
