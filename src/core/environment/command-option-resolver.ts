import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';

/**
 * Resolves the command tool's configured environment and path options.
 */
export interface CommandOptionResolver {
  readonly commandPaths: (
    value: unknown,
    sandboxRoot: string,
    concurrency: number,
  ) => Promise<readonly string[]>;
  readonly envFiles: (value: unknown, sandboxRoot: string) => readonly EnvFileSource[];
  readonly envVars: (value: unknown) => Readonly<Record<string, string>>;
}
