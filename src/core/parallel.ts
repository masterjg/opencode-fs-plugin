import * as os from "node:os";
import { FsError } from "./errors.js";

/**
 * Returns the configured or hardware concurrency limit.
 *
 * @returns {number}
 */
export function autoConcurrency(): number {
  const raw: string | undefined = process.env.OPENCODE_FS_CONCURRENCY;
  if (raw !== undefined) {
    const parsed: number = Number(raw);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return Math.max(1, os.availableParallelism());
}

/**
 * Validates an explicit concurrency limit.
 *
 * @param {number | undefined} value
 * @returns {number}
 */
export function clampConcurrency(value: number | undefined): number {
  if (value === undefined) return autoConcurrency();
  if (!Number.isInteger(value) || value < 1) {
    throw new FsError("concurrency must be a positive integer.", "invalid");
  }
  return value;
}

/**
 * Bounded parallel map that preserves input order and stops scheduling new
 * work as soon as the signal aborts or a task fails.
 * @primary
 *
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} mapper
 * @param {AbortSignal} [signal]
 * @returns {Promise<R[]>}
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new FsError("parallel limit must be a positive integer.", "invalid");
  }
  if (items.length === 0) return [];

  const results: R[] = new Array<R>(items.length);
  let next: number = 0;
  let failed: Error | undefined;

  /**
   * @returns {number | undefined}
   */
  const takeNext: () => number | undefined = (): number | undefined => {
    if (failed !== undefined) return undefined;
    if (signal?.aborted) {
      failed = new FsError("Operation interrupted.", "interrupted");
      return undefined;
    }
    const index: number = next++;
    return index >= items.length ? undefined : index;
  };

  /**
   * @returns {Promise<void>}
   */
  const worker: () => Promise<void> = async (): Promise<void> => {
    for (;;) {
      const index: number | undefined = takeNext();
      if (index === undefined) return;
      try {
        results[index] = await mapper(items[index] as T, index);
      } catch (error: unknown) {
        failed ??= error as Error;
        return;
      }
    }
  };

  const workers: Promise<void>[] = Array.from({ length: Math.min(limit, items.length) }, () : Promise<void> => worker());
  await Promise.all(workers);
  if (failed !== undefined) throw failed;
  return results;
}

/**
 * Bounds concurrent async work without holding a slot across nested calls.
 * Useful when a traversal recurses while only its syscalls need limiting.
 *
 * @param {number} limit
 * @returns {<T>(fn: () => Promise<T>) => Promise<T>}
 */
export function createLimiter(limit: number): <T>(fn: () => Promise<T>) => Promise<T> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new FsError("parallel limit must be a positive integer.", "invalid");
  }
  let active: number = 0;
  const queue: (() => void)[] = [];
  /** release. */
  const release: () => void = (): void => {
    const next: (() => void) | undefined = queue.shift();
    if (next === undefined) active--;
    else next();
  };
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active < limit) {
      active++;
    } else {
      await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : number => queue.push(resolve));
    }
    try {
      return await fn();
    } finally {
      release();
    }
  };
}

/**
 * Runs an async mapper with bounded concurrency.
 *
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<void>} mapper
 * @param {AbortSignal} [signal]
 * @returns {Promise<void>}
 */
export async function forEachLimit<T>(
  items: readonly T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  await mapLimit(
    items,
    limit,
    mapper,
    signal,
  );
}
