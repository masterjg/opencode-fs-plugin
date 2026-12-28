import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/** Reads normalized archive source member names, modes, payloads, and links. */
export interface SourceMemberReading {
  readonly data: (ctx: Ro<RunContext>, full: string) => Promise<Buffer>;
  readonly linkname: (ctx: Ro<RunContext>, full: string) => Promise<string>;
  readonly mode: (stats: Ro<Stats>) => number;
  readonly name: (name: string) => string;
}
