import {
  makeSandbox,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

/**
 * Creates the sandbox root for one case.
 *
 * @returns The fixture context.
 */
export const setup = async function setup(): Promise<CaseContext> {
  return await makeSandbox('fs-tier1-');
};

/**
 * Returns the tool stdout text.
 *
 * @param result - Run result.
 * @returns The stdout text.
 */
export const text = function text(result: DeepReadonly<RunSpecResult<never>>): string {
  return result.result.stdout.toString();
};
