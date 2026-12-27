import type { CpioOptions } from './cpio-options.js';

/** Input for the `cpio` tool. */
export interface CpioInput extends CpioOptions {
  readonly archive: string;
  readonly mode: 'create' | 'list' | 'extract';
}
