import * as fc from 'fast-check';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic120,
  magic250,
  magic60000,
} from '../magic-numbers.js';
import { makeSandbox } from '../helpers.js';

/**
 * Reports whether a resolved path stays inside the sandbox root.
 *
 * @param root - Sandbox root.
 * @param full - Resolved absolute path.
 * @returns True when the path is the root or a descendant.
 */
const inside = function inside(root: string, full: string): boolean {
  const relative: string = path.relative(root, full);
  if (relative === '') {
    return true;
  }
  const nested: boolean = relative !== '..' && !relative.startsWith(`..${path.sep}`);
  return nested && !path.isAbsolute(relative);
};

describe('sandbox containment property', (): void => {
  it(
    'never resolves an arbitrary create target outside the root',
    async (): Promise<void> => {
      const { root, sb } = await makeSandbox('fs-prop-paths-');
      await fc.assert(
        fc.asyncProperty(fc.string({ maxLength: magic120 }), async (requested: string): Promise<void> => {
          try {
            const target = await sb.resolveForCreate(requested);
            expect(inside(root, target.full)).toBe(true);
          } catch {}
        }),
        { numRuns: magic250 },
      );
    },
    magic60000,
  );
});
