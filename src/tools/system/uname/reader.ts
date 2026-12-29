import type { Info as UnameInfo } from './info.js';

/** Reads the current system identification values. */
export interface Reader {
  readonly read: () => UnameInfo;
}
