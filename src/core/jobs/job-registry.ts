import type { JobRecord } from './job-record.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Encapsulated collection of tracked background jobs. */
export class JobRegistry {
  private readonly records: Map<string, Ro<JobRecord>> = new Map<string, Ro<JobRecord>>();

  public add(job: Ro<JobRecord>): void {
    this.records.set(job.id, job);
  }

  public clear(): void {
    this.records.clear();
  }

  public get(id: string): Ro<JobRecord> | undefined {
    return this.records.get(id);
  }

  public list(): readonly Ro<JobRecord>[] {
    return [...this.records.values()];
  }

  public remove(id: string): boolean {
    return this.records.delete(id);
  }

  public size(): number {
    return this.records.size;
  }
}
