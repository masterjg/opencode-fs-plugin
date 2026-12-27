import type { ArMember } from './ar-member.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats one ar member as a 60-byte GNU header string. */
export interface ArHeaderFormatting {
  readonly format: (member: Ro<ArMember>) => string;
}
