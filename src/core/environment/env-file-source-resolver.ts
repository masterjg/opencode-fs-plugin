import type { EnvFileSource } from './env-file/env-file-source.js';

/** Resolves configured env-file option entries into deduplicated sources. */
export interface EnvFileSourceResolver {
  readonly resolve: (raw: unknown, sandboxRoot: string) => readonly EnvFileSource[];
}
