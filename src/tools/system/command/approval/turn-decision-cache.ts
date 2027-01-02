const TURN_SEPARATOR = '|';

/**
 * Caches settled permission decisions for one user turn, keyed by session,
 * message, decision kind, and boundary, across separate tool calls.
 */
export class TurnDecisionCache {
  private static readonly entries: Map<string, Promise<boolean>> = new Map<string, Promise<boolean>>();

  /**
   * Returns the cached settled outcome for one turn boundary, or creates,
   * caches, and returns it through the factory when no outcome exists yet.
   * A factory rejection is cached as well, so denials settle the boundary
   * for the rest of the turn.
   *
   * @param sessionID The session id input.
   * @param messageID The message id input.
   * @param kind The kind input.
   * @param boundary The boundary input.
   * @param factory The factory input.
   * @returns The resulting value.
   */
  public static async fetchOutcome(
    sessionID: string,
    messageID: string,
    kind: string,
    boundary: string,
    factory: () => Promise<boolean>,
  ): Promise<boolean> {
    TurnDecisionCache.prune(
      sessionID,
      messageID,
    );
    const key: string = TurnDecisionCache.key(
      sessionID,
      messageID,
      kind,
      boundary,
    );
    const cached: Promise<boolean> | undefined = TurnDecisionCache.entries.get(key);
    if (typeof cached !== 'undefined') {
      return await cached;
    }
    const created: Promise<boolean> = factory();
    TurnDecisionCache.entries.set(
      key,
      created,
    );
    return await created;
  }

  /**
   * Handles the key operation.
   *
   * @param sessionID The session id input.
   * @param messageID The message id input.
   * @param kind The kind input.
   * @param boundary The boundary input.
   * @returns The resulting value.
   */
  private static key(sessionID: string, messageID: string, kind: string, boundary: string): string {
    return [
      sessionID,
      messageID,
      kind,
      boundary,
    ].join(TURN_SEPARATOR);
  }

  /**
   * Handles the prune operation.
   *
   * @param sessionID The session id input.
   * @param messageID The message id input.
   */
  private static prune(sessionID: string, messageID: string): void {
    const sessionPrefix: string = `${sessionID}${TURN_SEPARATOR}`;
    const turnPrefix: string = `${sessionPrefix}${messageID}${TURN_SEPARATOR}`;
    for (const key of TurnDecisionCache.entries.keys()) {
      if (key.startsWith(sessionPrefix) && !key.startsWith(turnPrefix)) {
        TurnDecisionCache.entries.delete(key);
      }
    }
  }
}
