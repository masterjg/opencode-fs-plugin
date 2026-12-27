import type { Executable } from './executable.js';

/** Probes candidate directories for one executable path. */
export interface ExecutableProber {
  readonly probe: (
    command: string,
    directories: readonly string[],
    index: number,
  ) => Promise<Executable>;
}
