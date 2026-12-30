
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import { FsError } from '@/core/errors/fs-error.js';
import { IsSafeExecName } from '@/tools/system/command/surface/is-safe-exec-name.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/readonly/ro.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

const NUL_BYTE = '\0';

/**
 * Validates command name, argument NUL bytes, and per-call env overlay.
 */
export class ValidateCommand {
  private readonly env: ValidatedCommandEnvVarsResolver = new ValidatedCommandEnvVarsResolver(
    new ShellEnvNameValidator(),
  );

  private readonly safe: IsSafeExecName = new IsSafeExecName();

  /**
   * Validates the configured value.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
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
