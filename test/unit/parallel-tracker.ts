import { magic1, magic2 } from '../magic-numbers.js';

/** A task gate that records how many tasks overlap. */
export interface Tracker {

  /** Returns the highest number of overlapping tasks. */
  readonly peak: () => number;

  /** Runs one task inside the tracked slot. */
  readonly run: <T>(work: () => Promise<T>) => Promise<T>;
}

/** Waits long enough for overlapping tasks to be observed. */
export const settle = async function settle(): Promise<void> {
  await new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, magic2);
  });
};

/** Creates a gate that tracks the number of overlapping tasks. */
export const tracker = function tracker(): Tracker {
  let busy: number = 0;
  let highest: number = 0;

  const run: <T>(work: () => Promise<T>) => Promise<T> = async <T>(work: () => Promise<T>): Promise<T> => {
    busy += magic1;
    highest = busy > highest ? busy : highest;
    try {
      return await work();
    } finally {
      busy -= magic1;
    }
  };
  return { peak: (): number => highest, run };
};
