import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { ProcessLister } from '@/tools/shared/process/process-lister.js';
import type { ProcessReader } from '@/tools/shared/process/process-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const PID_PATTERN: RegExp = /^\d+$/u;

/** Runtime-backed process lister that scans numeric /proc entries concurrently. */
export class ProcProcessLister extends RuntimeService implements ProcessLister {
  private readonly reader: Ro<ProcessReader>;

  public constructor(runtime: Ro<Runtime>, reader: Ro<ProcessReader>) {
    super(runtime);
    this.reader = reader;
  }

  public async list(concurrency: number, signal?: Ro<AbortSignal>): Promise<ProcessInfo[]> {
    const entries: string[] = await this.runtime.fs.readdir('/proc');
    const pids: number[] = entries
      .filter((name: string): boolean => PID_PATTERN.test(name))
      .map(Number);
    const tasks: BoundedConcurrencyController = new BoundedConcurrencyController(Math.max(ONE, concurrency));
    const rows: (ProcessInfo | undefined)[] = await tasks.map({
      ...typeof signal === 'undefined' ? {} : { signal },
      items: pids,
      mapper: async (pid: number): Promise<ProcessInfo | undefined> => await this.reader.read(pid),
    });
    return rows.filter((row: ProcessInfo | undefined): row is ProcessInfo => typeof row !== 'undefined');
  }
}
