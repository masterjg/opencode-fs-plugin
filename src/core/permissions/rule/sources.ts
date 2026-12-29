import type { AgentInfoSource } from '../agent-info-source.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SessionInfoSource } from '../session-info-source.js';

/** Host sources used to read agent and session permission rules. */
export interface PermissionRuleSources {
  readonly agent?: Ro<AgentInfoSource> | null;
  readonly location?: Ro<{ readonly directory: string }>;
  readonly session?: Ro<SessionInfoSource> | null;
}
