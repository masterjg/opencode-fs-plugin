import { describe, expect, test } from "vitest";
import * as fc from "fast-check";
import { parseSize } from "../../src/core/format.js";
import { parseMode } from "../../src/core/mode.js";

describe("parser properties", () : void => {
  test("accepts every literal integer size and octal mode", () : void => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 1_000_000_000_000 }),
      fc.integer({ min: 0o100, max: 0o7777 }),
      (size: number, mode: number) : void => {
        expect(parseSize(String(size))).toBe(size);
        expect(parseMode(mode.toString(8), 0, false)).toBe(mode);
      },
    ), { numRuns: 250 });
  }, 60_000);
});
