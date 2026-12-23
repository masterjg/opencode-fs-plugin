import * as os from 'node:os';
import { errorMessage, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { getRuntime } from './runtime.js';
import { iterationDone } from './collection.js';
import { NO_VALUE } from './absent.js';

/**
 * Returns the configured or hardware concurrency limit.
 *
 * @returns
 */
export const autoConcurrency = function autoConcurrency(): number {
  const raw: string | undefined = getRuntime().env.OPENCODE_FS_CONCURRENCY;
  if (typeof raw !== 'undefined') {
    const parsed: number = Number(raw);
    if (Number.isInteger(parsed) && parsed > ZERO) {
      return parsed;
    }
  }
  return Math.max(ONE, os.availableParallelism());
};

/**
 * Validates an explicit concurrency limit.
 *
 * @param value -
 * @returns
 */
export const clampConcurrency = function clampConcurrency(value: number | undefined): number {
  if (typeof value === 'undefined') {
    return autoConcurrency();
  }
  if (!Number.isInteger(value) || value < ONE) {
    throw new FsError('concurrency must be a positive integer.', 'invalid');
  }
  return value;
};

/**
 * Bounded parallel map that preserves input order and stops scheduling new
 * work as soon as the signal aborts or a task fails.
 *
 * @param items -
 * @param limit -
 * @param mapper -
 * @param signal -
 * @returns
 */
const normalizeMapError = function normalizeMapError(error: unknown): Error {
  return error instanceof Error ? error : new Error(errorMessage(error));
};

class MapLimitState<T, R> {
  public failed: Error | undefined;

  public readonly results: R[];

  private readonly iterator: Iterator<T>;

  private readonly mapper: (item: T, index: number) => Promise<R>;

  private next: number = ZERO;

  private readonly signal: DeepReadonly<AbortSignal> | undefined;

  /** @param items - Input items. @param mapper - Per-item mapper. @param signal - Optional abort signal. */
  public constructor(
    items: readonly T[],
    mapper: (item: T, index: number) => Promise<R>,
    signal: DeepReadonly<AbortSignal> | undefined,
  ) {
    this.mapper = mapper;
    this.signal = signal;
    this.results = new Array<R>(items.length);
    this.iterator = items.values();
  }

  /**
   * Claims the next work item for one worker.
   *
   * @returns The next index and item, if scheduling may continue.
   */
  public takeNext(): { readonly index: number; readonly item: T } | undefined {
    if (typeof this.failed !== 'undefined') {
      return NO_VALUE;
    }
    if (this.signal?.aborted ?? false) {
      this.failed = new FsError('Operation interrupted.', 'interrupted');
      return NO_VALUE;
    }
    const entry: IteratorResult<T> = this.iterator.next();
    if (iterationDone(entry)) {
      return NO_VALUE;
    }
    const index: number = this.next;
    this.next += ONE;
    return { index, item: entry.value };
  }

  /**
   * Processes remaining items until none are available.
   *
   * @returns Resolves when this worker stops.
   */
  public async worker(): Promise<void> {
    const step: { readonly index: number; readonly item: T } | undefined = this.takeNext();
    if (typeof step === 'undefined') {
      return;
    }
    try {
      this.results[step.index] = await this.mapper(step.item, step.index);
    } catch (error: unknown) {
      this.failed ??= normalizeMapError(error);
      return;
    }
    await this.worker();
  }
}

export const mapLimit = async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
  signal?: DeepReadonly<AbortSignal>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < ONE) {
    throw new FsError('parallel limit must be a positive integer.', 'invalid');
  }
  if (items.length === ZERO) {
    return [];
  }
  const state: MapLimitState<T, R> = new MapLimitState(
    items,
    mapper,
    signal,
  );
  const count: number = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, async (): Promise<void> => await state.worker()));
  if (typeof state.failed !== 'undefined') {
    throw state.failed;
  }
  return state.results;
};

/**
 * Bounds concurrent async work without holding a slot across nested calls.
 * Useful when a traversal recurses while only its syscalls need limiting.
 *
 * @param limit -
 * @returns
 */
export const createLimiter = function createLimiter(limit: number): <T>(fn: () => Promise<T>) => Promise<T> {
  if (!Number.isInteger(limit) || limit < ONE) {
    throw new FsError('parallel limit must be a positive integer.', 'invalid');
  }
  let active: number = 0;
  const queue: (() => void)[] = [];

  /** Release. */
  const release: () => void = (): void => {
    const next: (() => void) | undefined = queue.shift();
    if (typeof next === 'undefined') {
      active -= ONE;
    } else {
      next();
    }
  };
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active < limit) {
      active += ONE;
    } else {
      await new Promise<void>((resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
        queue.push(resolve);
      });
    }
    try {
      return await fn();
    } finally {
      release();
    }
  };
};
