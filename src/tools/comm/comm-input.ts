import type { CommOptions } from './comm-options.js';

/** Input for the comm tool. */
export interface CommInput extends CommOptions {
  readonly left: string;
  readonly right: string;
}
