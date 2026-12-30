import { NO_VALUE } from '@/core/no-value.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import type { StatLineParser as ProcStatLineParser } from '@/core/process/proc/stat-line-parser.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';

/**
 * Runtime-backed /proc process reader with tolerant missing-file handling.
 */
export class ProcessReader extends RuntimeService {
  private readonly parser: ProcStatLineParser;

  /**
   * Creates the process reader instance.
   *
   * @param runtime The runtime input.
   * @param parser The parser input.
   */
  public constructor(runtime: Ro<Runtime>, parser: ProcStatLineParser) {
    super(runtime);
    this.parser = parser;
  }

  /**
   * Reads the configured value.
   *
   * @param pid The pid input.
   * @returns The resulting value.
   */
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
