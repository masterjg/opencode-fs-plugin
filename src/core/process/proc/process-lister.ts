import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import type { ProcessReader as ProcProcessReader } from '@/core/process/proc/process-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const PID_PATTERN: RegExp = /^\d+$/u;

/**
 * Runtime-backed process lister that scans numeric /proc entries concurrently.
 */
export class ProcessLister extends RuntimeService {
  private readonly reader: ProcProcessReader;

  /**
   * Creates the process lister instance.
   *
   * @param runtime The runtime input.
   * @param reader The reader input.
   */
  public constructor(runtime: Ro<Runtime>, reader: ProcProcessReader) {
    super(runtime);
    this.reader = reader;
  }

  /**
   * Handles the list operation.
   *
   * @param concurrency The concurrency input.
   * @param signal The signal input.
   * @returns The resulting value.
   */
  public async list(concurrency: number, signal?: Ro<AbortSignal>): Promise<ProcessInfo[]> {
    const entries: string[] = await this.runtime.fs.readdir('/proc');
    const pids: number[] = entries
      .filter((name: string): boolean => PID_PATTERN.test(name))
      .map(Number);
    const tasks: BoundedConcurrencyController = new BoundedConcurrencyController(
      Math.max(CollectionSizes.single, concurrency),
    );
    const rows: (ProcessInfo | undefined)[] = await tasks.map({
      ...typeof signal === 'undefined' ? {} : { signal },
      items: pids,

      /**
       * Handles the mapper operation.
       *
       * @param pid The pid input.
       * @returns The resulting value.
       */
      mapper: async (pid: number): Promise<ProcessInfo | undefined> => await this.reader.read(pid),
    });
    return rows.filter((row: ProcessInfo | undefined): row is ProcessInfo => typeof row !== 'undefined');
  }
}
