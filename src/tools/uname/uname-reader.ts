import type { UnameInfo } from './uname-info.js';

/** Reads the current system identification values. */
export interface UnameReader {
  readonly read: () => UnameInfo;
}
