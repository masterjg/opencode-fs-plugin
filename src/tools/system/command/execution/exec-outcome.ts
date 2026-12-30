import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Captured result and sandbox decisions of one child run.
 */
export interface ExecOutcome {
  readonly aborted: boolean;
  readonly exitCode: number;
  readonly networkMode: NetworkMode;
  readonly signal: string | null;
  readonly stderr: Buffer;
  readonly stdout: Buffer;
  readonly timedOut: boolean;
  readonly violations: readonly Ro<CommandViolation>[];
}
