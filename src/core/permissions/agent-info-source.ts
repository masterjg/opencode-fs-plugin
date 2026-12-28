/** Host lookup source for an agent's effective permissions. */
export interface AgentInfoSource {
  readonly get: (
    input: Readonly<{
      readonly agentID: string;
      readonly location?: Readonly<{ readonly directory?: string }>;
    }>,
  ) => Promise<Readonly<Record<string, unknown>> | null | undefined>;
}
