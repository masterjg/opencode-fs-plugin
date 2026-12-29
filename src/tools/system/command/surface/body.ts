import type { CommandMetadata } from './metadata.js';
import type { CommandViolation } from '../guards/violation.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Direct-call JSON body with decoded output and violation details. */
export interface CommandBody extends Omit<CommandMetadata, 'violations'> {
  readonly hint?: string;
  readonly stderr: string;
  readonly stdout: string;
  readonly violations: readonly Ro<CommandViolation>[];
}
