import { describe, it } from 'vitest';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { fixture } from './archive-security-support-fixture.js';
import type { Test } from './archive-security-support-model.js';

/**
 * Registers archive tests grouped by their first tuple field.
 *
 * @param tests - Test tuples in display order.
 */
export const defineArchiveTests = function defineArchiveTests(tests: DeepReadonly<readonly Test[]>): void {
  const titles: string[] = [...new Set(tests.map(([group]: Test): string => group))];
  for (const title of titles) {
    describe(title, (): void => {
      for (const [
        group,
        name,
        body,
        timeout,
      ] of tests) {
        if (group === title) {
          it(
            name,
            async (): Promise<void> => {
              await body(await fixture());
            },
            timeout,
          );
        }
      }
    });
  }
};
