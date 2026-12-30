import type { AgentInfoQuery } from '@/core/permissions/agent-info-query.js';
import type { InfoSnapshot as PermissionInfoSnapshot } from '@/core/permissions/info-snapshot.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Host lookup source for an agent's effective permissions.
 */
export interface AgentInfoSource {
  readonly get: (
    input: Ro<AgentInfoQuery>,
  ) => Promise<PermissionInfoSnapshot | null | undefined>;
}
