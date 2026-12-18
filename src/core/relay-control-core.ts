import type * as net from "node:net";
import { closeServer, type ControlSession, denyReason, integerOption, MAX_TIMER_MS, normalizeRunId, type PendingDecision, RELAY_CONTROL_DECIDED_HISTORY, RELAY_CONTROL_MAX_INFLIGHT, type RelayControlOptions, TIMEOUT_MS } from "./relay-control-helpers.js";
import { fs, getRuntime } from "./runtime.js";
import { ONE, ZERO } from "./numbers.js";
import type { RelayDecisionRequest, RelayVerdict } from "./relay-wire.js";
import type { DeepReadonly } from "./readonly.js";
import { encodeDecisionResponse } from "./relay-decision.js";
import { HEX_FFFFFFFF } from "./numbers-base.js";
import { NO_VALUE } from "./absent.js";

/**
 * Shared state and decision settlement for the relay control server.
 */
export class RelayControlCore {
  public readonly maxInflight: number;
  public readonly runId: bigint;
  public socketPath: string = "";
  protected readonly baseDir: string;
  protected connected: boolean = false;
  protected dir: string = "";
  protected readonly handshakeTimeoutMs: number;
  protected helloReceived: boolean = false;
  protected readonly requestTimeoutMs: number;
  protected server: net.Server | undefined;
  protected session: ControlSession | undefined;
  protected sessionClosed: boolean = false;
  protected started: boolean = false;
  private readonly assertNetwork: (resource: string) => Promise<void>;

  /**
   * @param options - Server options.
   */
  protected constructor(options: RelayControlOptions) {
    this.runId = normalizeRunId(options.runId);
    this.maxInflight = integerOption(options.maxInflight, RELAY_CONTROL_MAX_INFLIGHT, HEX_FFFFFFFF, "maxInflight");
    this.requestTimeoutMs = integerOption(options.requestTimeoutMs, TIMEOUT_MS.request, MAX_TIMER_MS, "requestTimeoutMs");
    this.handshakeTimeoutMs = integerOption(options.handshakeTimeoutMs, TIMEOUT_MS.handshake, MAX_TIMER_MS, "handshakeTimeoutMs");
    this.assertNetwork = options.assertNetwork;
    this.baseDir = options.baseDir ?? getRuntime().tmpdir();
  }

  /**
   * Cleans up a failed start attempt.
   *
   * @param dir - Created directory.
   * @returns Resolves once cleanup finishes.
   */
  protected async abortStart(dir: string): Promise<void> {
    if (typeof this.session !== "undefined") {this.endSession(this.session);}
    this.connected = false;
    const server: net.Server | undefined = this.server;
    if (typeof server !== "undefined") {await closeServer(server);}
    this.started = false;
    this.dir = "";
    this.socketPath = "";
    if (dir.length > ZERO) {await fs.rm(dir, { force: true, recursive: true });}
  }

  /**
   * Ends a session and clears pending timers.
   *
   * @param session - Active session.
   */
  protected endSession(session: DeepReadonly<ControlSession>): void {
    if (this.sessionClosed) {return;}
    this.sessionClosed = true;
    clearTimeout(session.handshakeTimer);
    const pending: Iterable<PendingDecision> = session.active.values();
    for (const request of pending) {clearTimeout(request.timer);}
    session.active.clear();
    session.socket.destroy();
    this.session = NO_VALUE;
  }

  /**
   * Evaluates one network resource request.
   *
   * @param session - Active session.
   * @param request - Decision request.
   * @returns Resolves after settlement.
   */
  protected async evaluate(session: DeepReadonly<ControlSession>, request: DeepReadonly<RelayDecisionRequest>): Promise<void> {
    try {
      await this.assertNetwork(request.resource);
      this.settle(session, request.id, ONE, "allowed");
    } catch (error: unknown) {
      this.settle(session, request.id, ZERO, denyReason(error));
    }
  }

  /**
   * Settles a decision once and records it in replay history.
   *
   * @param session - Active session.
   * @param id - Decision id.
   * @param verdict - Verdict.
   * @param reason - Diagnostic reason.
   */
  protected settle(session: DeepReadonly<ControlSession>, id: bigint, verdict: RelayVerdict, reason: string): void {
    const pending: PendingDecision | undefined = session.active.get(id);
    if (typeof pending !== "undefined") {
      session.active.delete(id);
      clearTimeout(pending.timer);
    }
    if (session.decided.has(id)) {return;}
    session.decided.set(id, true);
    while (session.decided.size > RELAY_CONTROL_DECIDED_HISTORY) {
      const oldest: bigint | undefined = Array.from(session.decided.keys())[ZERO];
      if (typeof oldest === "undefined") {break;}
      session.decided.delete(oldest);
    }
    if (this.sessionClosed) {return;}
    session.socket.write(encodeDecisionResponse({ id, reason, verdict }));
  }
}
