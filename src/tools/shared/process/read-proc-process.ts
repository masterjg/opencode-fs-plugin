import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { ProcessReader } from '@/tools/shared/process/process-reader.js';
import type { ProcStatParser } from '@/tools/shared/process/proc-stat-parser.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/** Runtime-backed /proc process reader with tolerant missing-file handling. */
export class ProcProcessReader extends RuntimeService implements ProcessReader {
  private readonly parser: Ro<ProcStatParser>;

  public constructor(runtime: Ro<Runtime>, parser: Ro<ProcStatParser>) {
    super(runtime);
    this.parser = parser;
  }

  public async read(pid: number): Promise<ProcessInfo | undefined> {
    const base: string = `/proc/${String(pid)}`;
    const [statText, cmdline, stats]: [
      string | undefined,
      Buffer | undefined,
      Stats | undefined,
    ] = await Promise.all([
      this.runtime.fs.readFile(`${base}/stat`, 'utf8').catch((): undefined => NO_VALUE),
      this.runtime.fs.readFile(`${base}/cmdline`).catch((): undefined => NO_VALUE),
      this.runtime.fs.stat(base).catch((): undefined => NO_VALUE),
    ]);
    if (typeof statText === 'undefined' || typeof stats === 'undefined') {
      return NO_VALUE;
    }
    return this.parser.parse(
      pid,
      statText,
      cmdline,
      stats.uid,
    );
  }
}
