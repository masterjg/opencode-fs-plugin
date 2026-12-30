import { values as processValues } from '@support/tools/system/process/values.js';

/**
 * Builds a synthetic /proc stat row for parser tests.
 *
 * @param pid The pid input.
 * @param comm The comm input.
 * @returns The resulting value.
 */
export const starterRow = function starterRow(pid: number, comm: string): string {
  return [
    `${String(pid)} (${comm}) S 1 1 1 0 -1 4194560`,
    '0 0 0 0 0 0 0 0 20 0 4 0',
    `${String(processValues.startTimeMain)} 100000 ${String(processValues.rssPages)}`,
  ].join(' ');
};
