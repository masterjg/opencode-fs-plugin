/**
 * Lookup input for an agent's effective permissions.
 */
export interface AgentInfoQuery {
  readonly agentID: string;
  readonly location?: Readonly<{ readonly directory?: string }>;
}
