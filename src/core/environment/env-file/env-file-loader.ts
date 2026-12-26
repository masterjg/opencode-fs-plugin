import type { EnvFileSource } from './env-file-source.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Loads and parses configured env files into child environment entries. */
export interface EnvFileLoader {
  readonly load: (file: string, label: string) => Promise<Readonly<Record<string, string>>>;
  readonly loadAll: (
    sources: readonly EnvFileSource[],
    concurrency: number,
    signal: Ro<AbortSignal>,
  ) => Promise<Readonly<Record<string, string>>>;
}
