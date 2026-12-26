import { ONE, ZERO } from './numbers.js';
import { iterationDone } from './collection.js';
import type { Ro } from './readonly.js';

export const eachSequential = async function eachSequential<T>(
  items: Ro<Iterable<Ro<T>>>,
  action: (item: Ro<T>, index: number) => Promise<void>,
): Promise<void> {
  const iterator: Iterator<Ro<T>> = items[Symbol.iterator]();
  const run = async function run(index: number): Promise<void> {
    const next: IteratorResult<Ro<T>> = iterator.next();
    if (iterationDone(next)) {
      return;
    }
    await action(next.value, index);
    await run(index + ONE);
  };
  await run(ZERO);
};
