import type { CommandOptionResolver } from './command-option-resolver.js';
import type { DeduplicatedEnvFileSourceResolver } from './deduplicated-env-file-source-resolver.js';
import type { Source as EnvFileSource } from './env-file/source.js';
import type { Ro } from '../support/readonly/ro.js';
import type { TrustedCommandPathResolver } from './trusted-command-path-resolver.js';
import type { ValidatedCommandEnvVarsResolver } from './env-vars/validated-command-env-vars-resolver.js';

/** Resolves validated command environment and path plugin options. */
export class ValidatedCommandOptionResolver implements CommandOptionResolver {
  private readonly dependencies: Ro<CommandOptionResolverDependencies>;

  public constructor(dependencies: Ro<CommandOptionResolverDependencies>) {
    this.dependencies = dependencies;
  }

  public async commandPaths(
    value: unknown,
    sandboxRoot: string,
    concurrency: number,
  ): Promise<readonly string[]> {
    return await this.dependencies.pathResolver.resolve(
      value,
      sandboxRoot,
      concurrency,
    );
  }

  public envFiles(value: unknown, sandboxRoot: string): readonly EnvFileSource[] {
    return this.dependencies.envFileResolver.resolve(value, sandboxRoot);
  }

  public envVars(value: unknown): Readonly<Record<string, string>> {
    return this.dependencies.envVarsResolver.resolve(value);
  }
}

/** Collaborators required by the validated command-option resolver. */
interface CommandOptionResolverDependencies {
  readonly envFileResolver: Ro<DeduplicatedEnvFileSourceResolver>;
  readonly envVarsResolver: Ro<ValidatedCommandEnvVarsResolver>;
  readonly pathResolver: Ro<TrustedCommandPathResolver>;
}
