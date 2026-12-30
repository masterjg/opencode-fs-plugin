import type { CommandOptionResolver } from '@/core/environment/command-option-resolver.js';
import type { DeduplicatedEnvFileSourceResolver } from '@/core/environment/deduplicated-env-file-source-resolver.js';
import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TrustedCommandPathResolver } from '@/core/environment/trusted-command-path-resolver.js';
import type {
  ValidatedCommandEnvVarsResolver,
} from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

/**
 * Resolves validated command environment and path plugin options.
 */
export class ValidatedCommandOptionResolver implements CommandOptionResolver {
  private readonly dependencies: Ro<CommandOptionResolverDependencies>;

  /**
   * Creates the validated command option resolver instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<CommandOptionResolverDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the command paths operation.
   *
   * @param value The value input.
   * @param sandboxRoot The sandbox root input.
   * @param concurrency The concurrency input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the env files operation.
   *
   * @param value The value input.
   * @param sandboxRoot The sandbox root input.
   * @returns The resulting value.
   */
  public envFiles(value: unknown, sandboxRoot: string): readonly EnvFileSource[] {
    return this.dependencies.envFileResolver.resolve(value, sandboxRoot);
  }

  /**
   * Handles the env vars operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public envVars(value: unknown): Readonly<Record<string, string>> {
    return this.dependencies.envVarsResolver.resolve(value);
  }
}

/**
 * Collaborators required by the validated command-option resolver.
 */
interface CommandOptionResolverDependencies {
  readonly envFileResolver: Ro<DeduplicatedEnvFileSourceResolver>;
  readonly envVarsResolver: Ro<ValidatedCommandEnvVarsResolver>;
  readonly pathResolver: Ro<TrustedCommandPathResolver>;
}
