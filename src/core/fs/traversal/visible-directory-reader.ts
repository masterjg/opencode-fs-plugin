import type { Dirent } from 'node:fs';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Reads directory entries while applying hidden-entry filtering and error mapping.
 */
export class VisibleDirectoryReader {
  private readonly errors: ErrorNormalizer;

  private readonly runtime: Ro<Runtime>;

  /**
   * Creates the visible directory reader instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.errors = errors;
    this.runtime = runtime;
  }

  /**
   * Reads the visible entries.
   *
   * @param current The current input.
   * @param gate The gate input.
   * @param includeHidden The include hidden input.
   * @returns The resulting value.
   */
  public async read(
    current: string,
    gate: Ro<Limiter>,
    includeHidden: boolean,
  ): Promise<Dirent[]> {
    let entries: Dirent[];
    try {
      entries = await gate.run(async (): Promise<Dirent[]> => await this.readDir(current));
    } catch (error: unknown) {
      throw this.errors.from(error, 'access');
    }
    if (includeHidden) {
      return entries;
    }
    return entries.filter((dirent: Ro<Dirent>): boolean => !dirent.name.startsWith('.'));
  }

  /**
   * Reads the dir.
   *
   * @param current The current input.
   * @returns The resulting value.
   */
  private async readDir(current: string): Promise<Dirent[]> {
    return await this.runtime.fs.readdir(current, { withFileTypes: true });
  }
}
