import type {
  Body,
  Fixture,
  Test,
} from './archive-security-support-model.js';
import { describe, it } from 'vitest';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { fixture } from './archive-security-support-fixture.js';

/** Registers archive tests grouped by their first tuple field. */
export const defineArchiveTests = function defineArchiveTests(tests: DeepReadonly<readonly Test[]>): void {
  const titles: string[] = [...new Set(tests.map(([group]: Test): string => group))];
  const runBody = async (body: Body): Promise<void> => {
    const context: DeepReadonly<Fixture> = await fixture();
    await body(context);
  };
  for (const title of titles) {
    const selected: readonly Test[] = tests.filter(([group]: Test): boolean => group === title);
    describe(title, (): void => {
      selected.forEach((entry: Test): void => {
        const [
          ,
          name,
          body,
          timeout,
        ] = entry;
        it(
          name,
          async (): Promise<void> => await runBody(body),
          timeout,
        );
      });
    });
  }
};
