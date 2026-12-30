import type { Metadata as CommandMetadata } from '@/tools/system/command/surface/metadata.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Direct-call JSON body with decoded output and violation details.
 */
export interface Body extends Omit<CommandMetadata, 'violations'> {
  readonly hint?: string;
  readonly stderr: string;
  readonly stdout: string;
  readonly violations: readonly Ro<CommandViolation>[];
}
