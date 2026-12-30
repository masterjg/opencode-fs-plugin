import type { Stats } from 'node:fs';

/**
 * One filesystem source member collected for an archive.
 */
export interface SourceMember {
  readonly full: string;
  readonly name: string;
  readonly stats: Stats;
}
