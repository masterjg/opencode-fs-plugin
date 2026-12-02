import { describe, expect, it } from "vitest";
import * as os from "node:os";
import { FsError } from "../../src/core/errors.js";
import { autoConcurrency, clampConcurrency, createLimiter, mapLimit } from "../../src/core/parallel.js";
import { runtimeEnv } from "../setup-runtime.js";

const VALUES: readonly number[] = [1, 2, 3, 4, 5, 6];

/**
 * Waits two milliseconds.
 *
 * @returns Nothing.
 */
const pause: () => Promise<void> = async () : Promise<void> => new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 2));

/**
 * Maps values while tracking the observed concurrency.
 *
 * @param limit - Concurrency limit.
 * @returns Results and the observed maximum.
 */
async function trackedMap(limit: number): Promise<{ result: number[]; maximum: number }> {
  let active: number = 0;
  let maximum: number = 0;
  const result: number[] = await mapLimit(VALUES, limit, async (value: number) : Promise<number> => {
    active++;
    maximum = Math.max(maximum, active);
    await pause();
    active--;
    return value * 2;
  });
  return { result, maximum };
}

describe("parallel helpers", () : void => {
  it("defaults to the available core count", () : void => {
    delete runtimeEnv().OPENCODE_FS_CONCURRENCY;
    expect(autoConcurrency()).toBe(Math.max(1, os.availableParallelism()));
  });

  it("reads a valid environment override", () : void => {
    runtimeEnv().OPENCODE_FS_CONCURRENCY = "3";
    expect(autoConcurrency()).toBe(3);
  });

  it("ignores invalid environment overrides", () : void => {
    for (const value of ["0", "nope"]) {
      runtimeEnv().OPENCODE_FS_CONCURRENCY = value;
      expect(autoConcurrency()).toBeGreaterThanOrEqual(1);
    }
  });

  it("clamps explicit concurrency", () : void => {
    expect(clampConcurrency(undefined)).toBe(autoConcurrency());
    expect(clampConcurrency(2)).toBe(2);
    for (const value of [0, 1.5]) expect(() : number => clampConcurrency(value)).toThrow(FsError);
  });

  it("maps in order with bounded concurrency", async () : Promise<void> => {
    const { result, maximum }: { result: number[]; maximum: number } = await trackedMap(2);
    expect(result).toEqual([2, 4, 6, 8, 10, 12]);
    expect(maximum).toBeLessThanOrEqual(2);
  });

  it("returns an empty result without scheduling", async () : Promise<void> => {
    expect(await mapLimit([], 2, async () : Promise<number> => 1)).toEqual([]);
  });

  it("rejects invalid limits", async () : Promise<void> => {
    await expect(mapLimit([1], 0, async () : Promise<number> => 1)).rejects.toThrow(FsError);
  });

  it("stops on the first task failure", async () : Promise<void> => {
    await expect(mapLimit([1, 2, 3], 2, async (value: number) : Promise<number> => {
      if (value === 2) throw new Error("boom");
      return value;
    })).rejects.toThrow("boom");
  });

  it("stops when the signal aborts", async () : Promise<void> => {
    const controller: AbortController = new AbortController();
    controller.abort();
    await expect(mapLimit([1, 2], 1, async (value: number) : Promise<number> => value, controller.signal))
      .rejects.toMatchObject({ code: "interrupted" });
  });

  it("limits work through a shared gate", async () : Promise<void> => {
    const limit: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(2);
    let active: number = 0;
    let maximum: number = 0;
    await Promise.all(VALUES.map((value: number) : Promise<number> => limit(async () : Promise<number> => {
      active++;
      maximum = Math.max(maximum, active);
      await pause();
      active--;
      return value;
    })));
    expect(maximum).toBeLessThanOrEqual(2);
  });

  it("validates the gate limit and releases after failures", async () : Promise<void> => {
    expect(() : <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(0)).toThrow(FsError);
    const limit: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(1);
    await expect(limit(async () : Promise<number> => {
      throw new Error("boom");
    })).rejects.toThrow("boom");
    expect(await limit(async () : Promise<number> => 1)).toBe(1);
  });
});
