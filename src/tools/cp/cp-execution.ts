import type { CpExecutionRequest } from './cp-execution-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validates and executes a planned cp operation. */
export interface CpExecution {
  readonly execute: (request: Ro<CpExecutionRequest>) => Promise<number[]>;
}
