import type { EnvFileSource } from '@/core/environment/env-file/env-file-source.js';

/** Shared optional command overrides for run context fixtures. */
export interface CommandContextOptions {
  readonly commandEnvFiles?: readonly EnvFileSource[];
  readonly commandEnvVars?: Readonly<Record<string, string>>;
  readonly commandPaths?: readonly string[];
  readonly concurrency?: number;
}
