import {
  decodeNamedRuns,
  type NamedRunRow,
  requireAt,
} from './fs-mutation-support-json.js';
import { describe, it } from 'vitest';
import { type MutationRun, setup } from './fs-mutation-support-fixtures.js';

type RawScenario = NamedRunRow & { readonly title: string };

const isScenarioRow = (row: NamedRunRow): row is RawScenario => typeof row.title === 'string';

/** Registers decoded scenario rows grouped by their suite title. */
export const describeJsonScenarios = (
  text: string,
  runs: readonly MutationRun[],
): void => {
  const rows: readonly RawScenario[] = decodeNamedRuns(text, 'scenario').filter(isScenarioRow);
  const titles: string[] = [...new Set(rows.map((row: RawScenario): string => row.title))];
  for (const title of titles) {
    describe(title, (): void => {
      for (const row of rows.filter((item: RawScenario): boolean => item.title === title)) {
        const run: MutationRun = requireAt(
          runs,
          row.run,
          'scenario run',
        );
        const body = async (): Promise<void> => {
          await run(await setup());
        };
        it(
          row.name,
          body,
          row.timeout,
        );
      }
    });
  }
};
