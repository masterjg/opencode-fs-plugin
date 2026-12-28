import type { CommandInput } from './command-input.js';
import type { PreparedCagedCommand } from './prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validates command name, arguments, and environment overlay. */
export interface CommandValidator {
  readonly validate: (
    input: Ro<CommandInput>,
  ) => Pick<PreparedCagedCommand, 'args' | 'command' | 'envVars'>;
}
