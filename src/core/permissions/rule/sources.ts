import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';

/**
 * Host sources used to read agent and session permission rules.
 */
export interface Sources {
  readonly agent?: Ro<AgentInfoSource> | null;
  readonly location?: Ro<{ readonly directory: string }>;
  readonly session?: Ro<SessionInfoSource> | null;
}
