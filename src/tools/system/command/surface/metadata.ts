import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';

/**
 * Tool metadata describing one command outcome.
 */
export interface Metadata {
  readonly aborted: boolean;
  readonly args: readonly string[];
  readonly command: string;
  readonly exitCode: number;
  readonly externalPaths: readonly string[];
  readonly network: boolean;
  readonly networkHosts: readonly string[];
  readonly networkMode: NetworkMode;
  readonly networkReason?: string;
  readonly sandboxBlocked: boolean;
  readonly signal: string | null;
  readonly timedOut: boolean;
  readonly violations: number;
}
