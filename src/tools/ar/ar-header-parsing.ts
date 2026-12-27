import type { ArHeader } from './ar-header.js';

/** Parses and validates one 60-byte ar member header string. */
export interface ArHeaderParsing {
  readonly parse: (header: string) => ArHeader;
}
