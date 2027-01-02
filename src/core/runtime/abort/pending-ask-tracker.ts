import { CollectionSizes } from '@/core/collection-sizes.js';
import type { PendingAsks } from '@/core/contracts/pending-asks.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const INITIAL_PENDING_COUNT = CollectionSizes.empty;

/**
 * Counts in-flight permission asks and notifies listeners when the
 * asking state flips between pending and settled.
 */
export class PendingAskTracker implements PendingAsks {
  private readonly listeners: ((asking: boolean) => void)[] = [];

  private pendingCount: number = INITIAL_PENDING_COUNT;

  /**
   * Gets the asking value.
   *
   * @returns The resulting value.
   */
  public get asking(): boolean {
    return this.pendingCount > CollectionSizes.empty;
  }

  /**
   * Runs one ask task tracked as pending until it settles.
   *
   * @param task The task input.
   * @returns The resulting value.
   */
  public async run<T>(task: () => Promise<T>): Promise<T> {
    this.begin();
    try {
      return await task();
    } finally {
      this.end();
    }
  }

  /**
   * Subscribes to asking-state transitions.
   *
   * @param listener The listener input.
   * @returns The resulting value.
   */
  public subscribe(listener: (asking: boolean) => void): () => void {
    this.listeners.push(listener);
    return (): void => {
      const index: number = this.listeners.indexOf(listener);
      if (index !== SequenceIndexes.notFound) {
        this.listeners.splice(
          index,
          CollectionSizes.single,
        );
      }
    };
  }

  /**
   * Handles the begin operation.
   */
  private begin(): void {
    this.pendingCount += CollectionSizes.single;
    if (this.pendingCount === CollectionSizes.single) {
      this.notify(true);
    }
  }

  /**
   * Handles the end operation.
   */
  private end(): void {
    this.pendingCount -= CollectionSizes.single;
    if (!this.asking) {
      this.notify(false);
    }
  }

  /**
   * Handles the notify operation.
   *
   * @param asking The asking input.
   */
  private notify(asking: boolean): void {
    for (const listener of this.listeners) {
      listener(asking);
    }
  }
}
