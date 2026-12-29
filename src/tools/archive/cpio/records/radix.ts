import type { NumberRadices } from '@/core/support/number-radices.js';

/** Numeric radix accepted by legacy cpio header fields. */
export type Radix = typeof NumberRadices.octal | typeof NumberRadices.hexadecimal;
