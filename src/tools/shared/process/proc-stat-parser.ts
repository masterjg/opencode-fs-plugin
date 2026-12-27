import type { ProcessInfo } from './process-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Parses one /proc stat row into process metadata. */
export interface ProcStatParser {
  readonly parse: (
    pid: number,
    text: string,
    cmdline: Ro<Buffer | undefined>,
    uid: number,
  ) => ProcessInfo | undefined;
}
