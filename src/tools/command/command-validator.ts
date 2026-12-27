import type { CommandInput } from './command-input.js';
import type { PreparedCommand } from './prepared-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validates command name, arguments, and environment overlay. */
export interface CommandValidator {
  readonly validate: (
    input: Ro<CommandInput>,
  ) => Pick<PreparedCommand, 'args' | 'command' | 'envVars'>;
}
