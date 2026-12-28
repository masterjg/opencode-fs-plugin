import type { CommandEnvVarsResolver } from '@/core/environment/env-vars/command-env-vars-resolver.js';
import type { CommandInput } from './command-input.js';
import type { CommandValidator } from './command-validator.js';
import type { ExecNameValidator } from './exec-name-validator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { IsSafeExecName } from './is-safe-exec-name.js';
import type { PreparedCagedCommand } from './prepared-caged-command.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

const NUL_BYTE = '\0';

/** Validates command name, argument NUL bytes, and per-call env overlay. */
export class ValidateCommand implements CommandValidator {
  private readonly env: Ro<CommandEnvVarsResolver> = new ValidatedCommandEnvVarsResolver(new ShellEnvNameValidator());

  private readonly safe: Ro<ExecNameValidator> = new IsSafeExecName();

  public validate(input: Ro<CommandInput>): Pick<PreparedCagedCommand, 'args' | 'command' | 'envVars'> {
    const command: string = input.command.trim();
    if (!this.safe.isSafe(command)) {
      throw new FsError(`command must be a bare executable name: "${input.command}"`, 'invalid');
    }
    const args: string[] = typeof input.args === 'undefined' ? [] : [...input.args];
    if (args.some((arg: string): boolean => arg.includes(NUL_BYTE))) {
      throw new FsError('arguments must not contain NUL bytes.', 'invalid');
    }
    const envVars: Readonly<Record<string, string>> = this.env.resolve(input.envVars, 'envVars');
    return {
      args,
      command,
      envVars,
    };
  }
}
