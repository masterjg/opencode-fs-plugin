/** Host lookup source for a session's effective permissions. */
export interface SessionInfoSource {
  readonly get: (
    input: Readonly<{ readonly sessionID: string }>,
  ) => Promise<Readonly<Record<string, unknown>> | null | undefined>;
}
