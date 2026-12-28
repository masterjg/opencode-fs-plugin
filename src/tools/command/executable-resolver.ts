import type { ResolvedExecutable } from './resolved-executable.js';

/** Resolves an allowlisted command name to an executable path. */
export interface ExecutableResolver {
  readonly resolve: (command: string, commandPaths?: readonly string[]) => Promise<ResolvedExecutable>;
}
