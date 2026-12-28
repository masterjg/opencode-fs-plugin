import { BoundedConcurrencyController } from '../runtime/concurrency/bounded-concurrency-controller.js';
import type { ExistingDirectoryRootFilter } from './existing-directory-root-filter.js';
import { ONE } from '../support/numbers/one.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';
import { ZERO } from '../support/numbers/zero.js';

/** Filters roots by realpath identity and directory metadata. */
export class RuntimeExistingDirectoryRootFilter extends RuntimeService implements ExistingDirectoryRootFilter {
  public async filter(roots: readonly string[], concurrency: number): Promise<readonly string[]> {
    const controller = new BoundedConcurrencyController(concurrency);
    const checks: readonly (readonly [string, boolean])[] = await controller.map({
      items: roots,
      mapper: async (root: string): Promise<readonly [string, boolean]> => await this.check(root),
    });
    return checks
      .filter((entry: readonly [string, boolean]): boolean => entry[ONE])
      .map((entry: readonly [string, boolean]): string => entry[ZERO]);
  }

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
