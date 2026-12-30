import type { JobRecord } from '@/core/jobs/persistence/job-record.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Encapsulated collection of tracked background jobs.
 */
export class Registry {
  private readonly records: Map<string, Ro<JobRecord>> = new Map<string, Ro<JobRecord>>();

  /**
   * Adds the configured value.
   *
   * @param job The job input.
   */
  public add(job: Ro<JobRecord>): void {
    this.records.set(job.id, job);
  }

  /**
   * Handles the clear operation.
   */
  public clear(): void {
    this.records.clear();
  }

  /**
   * Gets the configured value.
   *
   * @param id The id input.
   * @returns The resulting value.
   */
  public get(id: string): Ro<JobRecord> | undefined {
    return this.records.get(id);
  }

  /**
   * Handles the list operation.
   *
   * @returns The resulting value.
   */
  public list(): readonly Ro<JobRecord>[] {
    return [...this.records.values()];
  }

  /**
   * Removes the configured value.
   *
   * @param id The id input.
   * @returns The resulting value.
   */
  public remove(id: string): boolean {
    return this.records.delete(id);
  }

  /**
   * Handles the size operation.
   *
   * @returns The resulting value.
   */
  public size(): number {
    return this.records.size;
  }
}
