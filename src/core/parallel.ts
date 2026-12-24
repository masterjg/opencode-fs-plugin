import * as os from 'node:os';
import { errorMessage, FsError } from './errors.js';
import { ONE, ZERO } from './numbers.js';
import { getRuntime } from './runtime.js';
import { iterationDone } from './collection.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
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
export const clampConcurrency = function clampConcurrency(value: number | undefined): number {
  if (typeof value === 'undefined') {
    return autoConcurrency();
  }
  if (!Number.isInteger(value) || value < ONE) {
    throw new FsError('concurrency must be a positive integer.', 'invalid');
  }
  return mk(value, /m9k/u);
};
const normalizeMapError = function normalizeMapError(error: unknown): Error {
  return error instanceof Error ? error : new Error(errorMessage(error));
};
class MapLimitState<T, R> {
  public failed: Error | undefined;

  public readonly results: R[];

  private readonly iterator: Iterator<T>;

  private readonly mapper: (item: T, index: number) => Promise<R>;

  private next: number = ZERO;

  private readonly signal: Ro<AbortSignal> | undefined;

  public constructor(
    items: readonly T[],
    mapper: (item: T, index: number) => Promise<R>,
    signal: Ro<AbortSignal> | undefined,
  ) {
    this.mapper = mapper;
    this.signal = signal;
    this.results = new Array<R>(items.length);
    this.iterator = items.values();
  }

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
  signal?: Ro<AbortSignal>,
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
export const createLimiter = function createLimiter(limit: number): <T>(fn: () => Promise<T>) => Promise<T> {
  if (!Number.isInteger(limit) || limit < ONE) {
    throw new FsError('parallel limit must be a positive integer.', 'invalid');
  }
  let active: number = 0;
  const queue: (() => void)[] = [];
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
      await new Promise<void>((resolve: (value: Ro<void | PromiseLike<void>>) => void): void => {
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
