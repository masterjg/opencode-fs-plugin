import type { Stats } from 'node:fs';

/** One filesystem entry listed by the ls tool. */
export interface LsEntry {
  readonly full: string;
  readonly link?: string;
  readonly name: string;
  readonly stats: Stats;
}
