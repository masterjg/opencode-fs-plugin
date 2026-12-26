import * as fc from 'fast-check';
import * as path from 'node:path';
import { expect, test } from 'vitest';
import { NUMBER_250, NUMBER_60000 } from '../../src/core/numbers.js';
import { makeSandbox } from '../helpers.js';
import { NUMBER_120 } from '../numbers.js';

/** Reports whether a resolved path stays inside the sandbox root. */
const inside = function inside(root: string, full: string): boolean {
  const relative: string = path.relative(root, full);
  const escapes: boolean = relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  return relative === '' || !escapes;
};

test(
  'sandbox containment property never resolves an arbitrary create target outside the root',
  async (): Promise<void> => {
    const { root, sb } = await makeSandbox('fs-prop-paths-');
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: NUMBER_120 }), async (requested: string): Promise<void> => {
        try {
          const target = await sb.resolveForCreate(requested);
          expect(inside(root, target.full)).toBe(true);
        } catch {}
      }),
      { numRuns: NUMBER_250 },
    );
  },
  NUMBER_60000,
);
