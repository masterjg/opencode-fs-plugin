import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import type { Controller as ConcurrencyController } from '@/core/runtime/concurrency/controller.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import type { ParallelMapRequest } from '@/core/runtime/concurrency/parallel-map-request.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/** Bounded controller for parallel maps, limiters, and sequential iteration. */
export class BoundedConcurrencyController implements ConcurrencyController {
  public readonly limit: number;

  public constructor(limit: number) {
    BoundedLimiter.assertLimit(limit);
    this.limit = limit;
  }

  private static isDone(result: {
    readonly done?: boolean;
    readonly value: unknown;
  }): result is { readonly done: true; readonly value: unknown } {
    return Boolean(result.done);
  }

  public createLimiter(): Limiter {
    return new BoundedLimiter(this.limit);
  }

  public async eachSequential<T>(
    items: readonly T[],
    visitor: (item: T, index: number) => Promise<void>,
  ): Promise<void> {
    await this.sequentialStep(
      items[Symbol.iterator](),
      visitor,
      SequenceIndexes.first,
    );
  }

  public async map<T, R>(request: ParallelMapRequest<T, R>): Promise<R[]> {
    const {
      items,
      mapper,
      signal,
    } = request;

    const iterator: Iterator<T> = items[Symbol.iterator]();

    const results: R[] = new Array<R>(items.length);
    let nextIndex: number = SequenceIndexes.first;
    const worker = async (): Promise<void> => {
      if (signal?.aborted ?? false) {
        throw new FsError('Operation interrupted.', 'interrupted');
      }
      const next: IteratorResult<T> = iterator.next();
      if (BoundedConcurrencyController.isDone(next)) {
        return;
      }
      const index: number = nextIndex;
      nextIndex += SequenceIndexes.next;
      results[index] = await mapper(next.value, index);
      await worker();
    };

    const count: number = Math.min(this.limit, items.length);

    const workers: Promise<void>[] = [];
    for (let index: number = SequenceIndexes.first; index < count; index += SequenceIndexes.next) {
      workers.push(worker());
    }
    await Promise.all(workers);
    return results;
  }

  private async sequentialStep<T>(
    iterator: Ro<Iterator<T>>,
    visitor: (item: T, index: number) => Promise<void>,
    position: number,
  ): Promise<void> {
    const next: IteratorResult<T> = iterator.next();
    if (BoundedConcurrencyController.isDone(next)) {
      return;
    }
    await visitor(next.value, position);
    await this.sequentialStep(
      iterator,
      visitor,
      position + SequenceIndexes.next,
    );
  }
}
