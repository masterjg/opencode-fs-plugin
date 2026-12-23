import { ONE, ZERO } from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { iterationDone } from './collection.js';

/**
 * Runs an async action for each iterated item in order.
 *
 * @param items - Items to iterate.
 * @param action - Async action for one item.
 * @returns Resolves when every item has been processed.
 */
export const eachSequential = async function eachSequential<T>(
  items: DeepReadonly<Iterable<DeepReadonly<T>>>,
  action: (item: DeepReadonly<T>, index: number) => Promise<void>,
): Promise<void> {
  const iterator: Iterator<DeepReadonly<T>> = items[Symbol.iterator]();
  const run = async function run(index: number): Promise<void> {
    const next: IteratorResult<DeepReadonly<T>> = iterator.next();
    if (iterationDone(next)) {
      return;
    }
    await action(next.value, index);
    await run(index + ONE);
  };
  await run(ZERO);
};
