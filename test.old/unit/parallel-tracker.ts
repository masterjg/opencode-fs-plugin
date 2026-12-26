import {
  ONE,
  SIX,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { setTimeout as delay } from 'node:timers/promises';

/** Shared task values used by the parallel case tables. */
const buildValues = function buildValues(): number[] {
  const values: number[] = [];
  for (let index: number = ZERO; index < SIX; index += ONE) {
    values.push(index + ONE);
  }
  return values;
};

export const PARALLEL_VALUES: readonly number[] = Object.freeze(buildValues());

/** A task gate that records how many tasks overlap. */
export interface Tracker {

  /** Returns the highest number of overlapping tasks. */
  readonly peak: () => number;

  /** Runs one task inside the tracked slot. */
  readonly run: <T>(work: () => Promise<T>) => Promise<T>;
}

/** Waits long enough for overlapping tasks to be observed. */
export const settle = async function settle(): Promise<void> {
  await delay(TWO);
};

/** Creates a gate that tracks the number of overlapping tasks. */
export const tracker = function tracker(): Tracker {
  let busy: number = 0;
  let highest: number = 0;
  const run = async <T>(work: () => Promise<T>): Promise<T> => {
    busy += ONE;
    highest = busy > highest ? busy : highest;
    try {
      return await work();
    } finally {
      busy -= ONE;
    }
  };
  return { peak: (): number => highest, run };
};
