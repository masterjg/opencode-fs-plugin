import { describe, expect, it } from "vitest";
import * as os from "node:os";
import { FsError } from "../../src/core/errors.js";
import { autoConcurrency, clampConcurrency, createLimiter, mapLimit } from "../../src/core/parallel.js";
import { runtimeEnv } from "../setup-runtime.js";

const VALUES: readonly number[] = Object.freeze([1, 2, 3, 4, 5, 6]);

/** A task gate that records how many tasks overlap. */
interface Tracker {
  /** Runs one task inside the tracked slot. */
  readonly run: <T>(work: () => Promise<T>) => Promise<T>;
  /** Returns the highest number of overlapping tasks. */
  readonly peak: () => number;
}

/**
 * Waits long enough for overlapping tasks to be observed.
 *
 * @returns Nothing.
 */
async function settle(): Promise<void> {
  await new Promise<void>((resolve: () => void) : void => {
    setTimeout(resolve, 2);
  });
}

/**
 * Creates a gate that tracks the number of overlapping tasks.
 *
 * @returns The tracking gate.
 */
function tracker(): Tracker {
  let busy: number = 0;
  let highest: number = 0;
  /**
   * Runs one task inside the tracked slot.
   *
   * @param work - The task to run.
   * @returns The task result.
   */
  const run: <T>(work: () => Promise<T>) => Promise<T> = async <T>(work: () => Promise<T>) : Promise<T> => {
    busy += 1;
    highest = busy > highest ? busy : highest;
    try {
      return await work();
    } finally {
      busy -= 1;
    }
  };
  return { run, peak: (): number => highest };
}

const CASES: readonly (readonly [string, () => void | Promise<void>])[] = [
  ["defaults to the available core count", () : void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    delete env.OPENCODE_FS_CONCURRENCY;
    expect(autoConcurrency()).toBe(Math.max(1, os.availableParallelism()));
  }],
  ["reads a valid environment override", () : void => {
    runtimeEnv().OPENCODE_FS_CONCURRENCY = "3";
    expect(autoConcurrency()).toBe(3);
  }],
  ["ignores invalid environment overrides", () : void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    for (const value of ["0", "nope"]) {
      env.OPENCODE_FS_CONCURRENCY = value;
      expect(autoConcurrency()).toBeGreaterThanOrEqual(1);
    }
  }],
  ["clamps explicit concurrency", () : void => {
    expect(clampConcurrency(undefined)).toBe(autoConcurrency());
    expect(clampConcurrency(2)).toBe(2);
    for (const value of [0, 1.5]) expect(() : number => clampConcurrency(value)).toThrow(FsError);
  }],
  ["maps in order with bounded concurrency", async () : Promise<void> => {
    const gate: Tracker = tracker();
    const doubled: number[] = await mapLimit(VALUES, 2, (value: number) : Promise<number> =>
      gate.run(async () : Promise<number> => {
        await settle();
        return value * 2;
      }));
    expect(doubled).toEqual([2, 4, 6, 8, 10, 12]);
    expect(gate.peak() <= 2).toBe(true);
  }],
  ["returns an empty result without scheduling", async () : Promise<void> => {
    expect(await mapLimit([], 2, async () : Promise<number> => 1)).toEqual([]);
  }],
  ["rejects invalid limits", async () : Promise<void> => {
    await expect(mapLimit([1], 0, async () : Promise<number> => 1)).rejects.toThrow(FsError);
  }],
  ["stops on the first task failure", async () : Promise<void> => {
    /**
     * Fails when the value is two.
     *
     * @param value - The task value.
     * @returns The value unchanged.
     */
    const fail: (value: number) => Promise<number> = async (value: number) : Promise<number> => {
      if (value === 2) throw new Error("boom");
      return value;
    };
    await expect(mapLimit([1, 2, 3], 2, fail)).rejects.toThrow("boom");
  }],
  ["stops when the signal aborts", async () : Promise<void> => {
    const stop: AbortController = new AbortController();
    stop.abort();
    await expect(mapLimit([1, 2], 1, async (value: number) : Promise<number> => value, stop.signal))
      .rejects.toMatchObject({ code: "interrupted" });
  }],
  ["limits work through a shared gate", async () : Promise<void> => {
    const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(2);
    const probe: Tracker = tracker();
    await Promise.all(VALUES.map((value: number) : Promise<number> => gate((): Promise<number> =>
      probe.run(async () : Promise<number> => {
        await settle();
        return value;
      }))));
    expect(probe.peak()).toBeLessThanOrEqual(2);
  }],
  ["validates the gate limit and releases after failures", async () : Promise<void> => {
    expect(() : <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(0)).toThrow(FsError);
    const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(1);
    await expect(gate(async () : Promise<number> => {
      throw new Error("boom");
    })).rejects.toThrow("boom");
    expect(await gate(async () : Promise<number> => 1)).toBe(1);
  }],
];

const SUITE: string = "parallel helpers";

describe(SUITE, () : void => {
  for (const row of CASES) it(row[0], row[1]);
});
