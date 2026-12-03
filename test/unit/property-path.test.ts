import { describe, expect, it } from "vitest";
import * as path from "node:path";
import * as fc from "fast-check";
import { makeSandbox } from "../helpers.js";

describe("sandbox containment property", () : void => {
  it("never resolves an arbitrary create target outside the root", async () : Promise<void> => {
    const { root, sb } = await makeSandbox("fs-prop-paths-");
    await fc.assert(fc.asyncProperty(fc.string({ maxLength: 120 }), async (requested: string) : Promise<void> => {
      try {
        const target = await sb.resolveForCreate(requested);
        expect(inside(root, target.full)).toBe(true);
      } catch {
        // Rejection is the other valid containment outcome.
      }
    }), { numRuns: 250 });
  }, 60_000);
});

/**
 * Reports whether a resolved path stays inside the sandbox root.
 *
 * @param root - Sandbox root.
 * @param full - Resolved absolute path.
 * @returns True when the path is the root or a descendant.
 */
function inside(root: string, full: string): boolean {
  const relative: string = path.relative(root, full);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}
