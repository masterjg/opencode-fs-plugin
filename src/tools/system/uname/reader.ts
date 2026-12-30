import type { Info as UnameInfo } from '@/tools/system/uname/info.js';

/**
 * Reads the current system identification values.
 */
export interface Reader {
  readonly read: () => UnameInfo;
}
