import type * as Procage from 'procage';

/**
 * Captured procage child output including buffers and timeout flag.
 */
export type SpawnOutcome = Procage.Exit & {
  readonly stderr: Buffer;
  readonly stdout: Buffer;
  readonly timedOut: boolean;
};
