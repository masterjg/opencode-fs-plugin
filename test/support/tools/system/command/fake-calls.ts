import { RecordingCounts } from '@support/recording-counts.js';

/**
 * Represents the fake calls component.
 */
export class FakeCalls {
  public cages: number = RecordingCounts.initial;

  public withProxy: number = RecordingCounts.initial;

  /**
   * Adds the cage.
   */
  public addCage(): void {
    this.cages += RecordingCounts.perEvent;
  }

  /**
   * Adds the proxy.
   */
  public addProxy(): void {
    this.withProxy += RecordingCounts.perEvent;
  }
}
