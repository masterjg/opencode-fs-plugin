import type { CpioRadix } from './cpio-radix.js';

/** Parses one eight-digit cpio field in hexadecimal or octal radix. */
export interface CpioFieldParsing {
  readonly parse: (text: string, radix: CpioRadix) => number;
}
