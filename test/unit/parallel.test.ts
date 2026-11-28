/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as os from "node:os";
import { FsError } from "../../src/core/errors.js";
import {
  autoConcurrency,
  clampConcurrency,
  createLimiter,
  forEachLimit,
  mapLimit,
} from "../../src/core/parallel.js";

const original: string | undefined = process.env.OPENCODE_FS_CONCURRENCY;

afterEach(() : void => {
  if (original === undefined) delete process.env.OPENCODE_FS_CONCURRENCY;
  else process.env.OPENCODE_FS_CONCURRENCY = original;
});

describe("parallel helpers", () : void => {
  it("defaults to the available core count", () : void => {
    delete process.env.OPENCODE_FS_CONCURRENCY;
    expect(autoConcurrency()).toBe(Math.max(1, os.availableParallelism()));
  });

  it("reads a valid environment override", () : void => {
    process.env.OPENCODE_FS_CONCURRENCY = "3";
    expect(autoConcurrency()).toBe(3);
  });

  it("ignores invalid environment overrides", () : void => {
    process.env.OPENCODE_FS_CONCURRENCY = "0";
    expect(autoConcurrency()).toBeGreaterThanOrEqual(1);
    process.env.OPENCODE_FS_CONCURRENCY = "nope";
    expect(autoConcurrency()).toBeGreaterThanOrEqual(1);
  });

  it("clamps explicit concurrency", () : void => {
    expect(clampConcurrency(undefined)).toBe(autoConcurrency());
    expect(clampConcurrency(2)).toBe(2);
    expect(() : number => clampConcurrency(0)).toThrow(FsError);
    expect(() : number => clampConcurrency(1.5)).toThrow(FsError);
  });

  it("maps in order with bounded concurrency", async () : Promise<void> => {
    let active: number = 0;
    let maximum: number = 0;
    const result: number[] = await mapLimit(
                                     [
                                              1,
                                              2,
                                              3,
                                              4,
                                              5,
                                            ],
                                     2,
                                     async (value: number) : Promise<number> => {
      active++;
      maximum = Math.max(maximum, active);
      await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 2));
      active--;
      return value * 2;
    },
                                   );
    expect(result).toEqual([
                             2,
                             4,
                             6,
                             8,
                             10,
                           ]);
    expect(maximum).toBeLessThanOrEqual(2);
  });

  it("returns an empty result without scheduling", async () : Promise<void> => {
    expect(await mapLimit(
                   [],
                   2,
                   async () : Promise<number> => 1),
                 ).toEqual([]);
  });

  it("rejects invalid limits", async () : Promise<void> => {
    await expect(mapLimit(
                   [1],
                   0,
                   async () : Promise<number> => 1),
                 ).rejects.toThrow(FsError);
  });

  it("stops on the first task failure", async () : Promise<void> => {
    await expect(
      mapLimit(
        [
                 1,
                 2,
                 3,
               ],
        2,
        async (value: number) : Promise<number> => {
        if (value === 2) throw new Error("boom");
        return value;
      },
      ),
    ).rejects.toThrow("boom");
  });

  it("stops when the signal aborts", async () : Promise<void> => {
    const controller: AbortController = new AbortController();
    controller.abort();
    await expect(
      mapLimit(
        [1, 2],
        1,
        async (value: number) : Promise<number> => value,
        controller.signal,
      ),
    ).rejects.toMatchObject({ code: "interrupted" });
  });

  it("limits work through a shared gate", async () : Promise<void> => {
    const limit: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(2);
    let active: number = 0;
    let maximum: number = 0;
    await Promise.all(
      [
        1,
        2,
        3,
        4,
        5,
        6,
      ].map((value: number) : Promise<number> =>
        limit(async () : Promise<number> => {
          active++;
          maximum = Math.max(maximum, active);
          await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 2));
          active--;
          return value;
        }),
      ),
    );
    expect(maximum).toBeLessThanOrEqual(2);
  });

  it("validates the gate limit and releases after failures", async () : Promise<void> => {
    expect(() : <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(0)).toThrow(FsError);
    const limit: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(1);
    await expect(limit(async () : Promise<never> => {
      throw new Error("boom");
    })).rejects.toThrow("boom");
    await expect(limit(async () : Promise<number> => 1)).resolves.toBe(1);
  });

  it("runs forEachLimit", async () : Promise<void> => {
    const seen: number[] = [];
    await forEachLimit(
            [
                         1,
                         2,
                         3,
                       ],
            2,
            async (value: number) : Promise<void> => {
      seen.push(value);
    },
          );
    expect(seen.sort()).toEqual([
                                  1,
                                  2,
                                  3,
                                ]);
  });
});
