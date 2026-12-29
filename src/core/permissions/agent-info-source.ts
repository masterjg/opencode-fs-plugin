import type { AgentInfoQuery } from './agent-info-query.js';
import type { InfoSnapshot as PermissionInfoSnapshot } from './info-snapshot.js';
import type { Ro } from '../support/readonly/ro.js';

/** Host lookup source for an agent's effective permissions. */
export interface AgentInfoSource {
  readonly get: (
    input: Ro<AgentInfoQuery>,
  ) => Promise<PermissionInfoSnapshot | null | undefined>;
}
