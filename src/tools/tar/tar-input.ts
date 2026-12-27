import type { TarOptions } from './tar-options.js';

/** Input for the `tar` tool. */
export interface TarInput extends TarOptions {
  readonly archive: string;
  readonly mode: 'create' | 'list' | 'extract';
}
