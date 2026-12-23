import { describe, it } from 'vitest';
import { type Probe, TITLES } from './batch1-system-support.js';
import { eachSequential } from '../../src/core/sequential.js';
import { makeSandbox } from '../helpers.js';
import { ROWS_A } from './batch1-system-rows-a.js';
import { ROWS_B } from './batch1-system-rows-b.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const ROWS: readonly Probe[] = [...ROWS_A, ...ROWS_B];

for (const [key, [group, test]] of Object.entries(TITLES)) {
  describe(group, (): void => {
    it(test, async (): Promise<void> => {
      const { sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-batch1-system-');
      await eachSequential(ROWS, async (row): Promise<void> => {
        if (row.key === key) {
          await row.run(sb);
        }
      });
    });
  });
}
