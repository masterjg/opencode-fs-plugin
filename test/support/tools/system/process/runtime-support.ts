import { overrides as procOverrides } from '@support/tools/system/process/proc/overrides.js';
import { statSupport as procStatSupport } from '@support/tools/system/process/proc/stat-support.js';

/**
 * Shared synthetic /proc filesystem overrides for process tool tests.
 */
export const runtimeSupport = {
  makeOverrides: procOverrides.makeOverrides,
  makeStatRow: procStatSupport.makeStatRow,
};
