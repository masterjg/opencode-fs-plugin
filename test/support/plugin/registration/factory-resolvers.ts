import type { Resolver as ConcurrencyResolver } from '@/core/runtime/concurrency/resolver.js';
import type { ProjectRootLocator } from '@/core/sandbox/workspace/project-root-locator.js';

const RESOLVED_CONCURRENCY = 2;

/**
 * Shared recording resolvers for registration factory harness tests.
 */
export const factoryResolvers = {
  /**
   * Handles the concurrency resolver operation.
   *
   * @param record The record input.
   * @returns The resulting value.
   */
  concurrencyResolver: (record: (value: unknown) => void): ConcurrencyResolver => ({
    /**
     * Handles the auto operation.
     */
    auto: (): number => {
      throw new Error('auto is unused');
    },

    /**
     * Resolves the configured value.
     *
     * @param value The value input.
     * @returns The resulting value.
     */
    resolve: (value: unknown): number => {
      record(value);
      return RESOLVED_CONCURRENCY;
    },
  }),

  /**
   * Handles the project root locator operation.
   *
   * @param record The record input.
   * @returns The resulting value.
   */
  projectRootLocator: (record: (directory: string) => void): ProjectRootLocator => ({
    /**
     * Finds the configured value.
     *
     * @param directory The directory input.
     * @returns The resulting value.
     */
    find: async (directory: string): Promise<string> => {
      record(directory);
      return await Promise.resolve('/repo-root');
    },
  }),
};
