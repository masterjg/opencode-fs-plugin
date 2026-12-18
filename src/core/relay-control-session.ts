import type * as net from "node:net";
import { type ControlSession, ignoreListenerError } from "./relay-control-helpers.js";
import { decodeDecisionRequest, decodeHello, encodeHelloAck, RELAY_DECIDE_REQUEST, RELAY_HELLO, type RelayDecisionRequest, RelayFrameReader, type RelayHello, RelayProtocolError } from "./relay-protocol.js";
import { arrayValue } from "./collection.js";
import type { DeepReadonly } from "./readonly.js";
import { RelayControlCore } from "./relay-control-core.js";
import { ZERO } from "./numbers.js";

/**
 * Protocol session handling for the relay control server.
 */
export class RelayControlSession extends RelayControlCore {
  /**
   * Accepts one relay control connection.
   *
   * @param socket - Accepted socket.
   */
  protected accept(socket: DeepReadonly<net.Socket>): void {
    if (this.connected) {
      socket.destroy();
      return;
    }
    this.connected = true;
    this.helloReceived = false;
    this.sessionClosed = false;
    socket.setNoDelay(true);
    const sessions: ControlSession[] = [];
    const handshakeTimer: NodeJS.Timeout = setTimeout(() : void => {
      this.endSession(arrayValue(sessions, ZERO, "relay control session missing"));
    }, this.handshakeTimeoutMs);
    handshakeTimer.unref();
    const session: ControlSession = {
      active: new Map(),
      decided: new Map(),
      handshakeTimer,
      reader: new RelayFrameReader(),
      socket,
    };
    sessions.push(session);
    this.session = session;
    const endSession: () => void = () : void => { this.endSession(session); };
    socket.on("data", (chunk: DeepReadonly<Buffer>) : void => { this.onData(session, chunk); });
    socket.on("error", endSession);
    socket.on("close", endSession);
  }

  /**
   * Dispatches one decoded frame.
   *
   * @param session - Active session.
   * @param payload - Frame payload.
   */
  protected dispatch(session: DeepReadonly<ControlSession>, payload: DeepReadonly<Buffer>): void {
    const type: number = payload.readUInt8(ZERO);
    if (type === RELAY_HELLO) {
      this.onHello(session, payload);
      return;
    }
    if (type === RELAY_DECIDE_REQUEST) {
      this.onRequest(session, payload);
      return;
    }
    throw new RelayProtocolError(`unexpected relay message type: ${String(type)}`);
  }

  /**
   * Handles incoming bytes for a session.
   *
   * @param session - Active session.
   * @param chunk - Incoming bytes.
   */
  protected onData(session: DeepReadonly<ControlSession>, chunk: DeepReadonly<Buffer>): void {
    try {
      const frames: Buffer[] = session.reader.push(chunk);
      for (const payload of frames) {
        this.dispatch(session, payload);
      }
    } catch {
      this.endSession(session);
    }
  }

  /**
   * Handles a HELLO frame.
   *
   * @param session - Active session.
   * @param payload - Frame payload.
   */
  protected onHello(session: DeepReadonly<ControlSession>, payload: DeepReadonly<Buffer>): void {
    const hello: RelayHello = decodeHello(payload);
    if (this.helloReceived) {
      throw new RelayProtocolError("duplicate HELLO");
    }
    if (hello.runId !== this.runId) {
      throw new RelayProtocolError("HELLO run id does not match this relay run");
    }
    this.helloReceived = true;
    clearTimeout(session.handshakeTimer);
    session.socket.write(encodeHelloAck(this.runId, this.maxInflight));
  }

  /**
   * Handles a DECIDE_REQ frame.
   *
   * @param session - Active session.
   * @param payload - Frame payload.
   */
  protected onRequest(session: DeepReadonly<ControlSession>, payload: DeepReadonly<Buffer>): void {
    if (!this.helloReceived) {throw new RelayProtocolError("DECIDE_REQ before HELLO");}
    const request: RelayDecisionRequest = decodeDecisionRequest(payload);
    if (session.active.has(request.id)) {
      throw new RelayProtocolError(`duplicate in-flight decision id: ${String(request.id)}`);
    }
    if (session.decided.has(request.id)) {
      throw new RelayProtocolError(`stale decision id: ${String(request.id)}`);
    }
    if (session.active.size >= this.maxInflight) {
      this.settle(session, request.id, ZERO, "inflight limit");
      return;
    }
    const timer: NodeJS.Timeout = setTimeout(() : void => { this.settle(
      session,
      request.id,
      ZERO,
      "decision timeout",
    ); }, this.requestTimeoutMs);
    timer.unref();
    session.active.set(request.id, { timer });
    this.evaluate(session, request).catch(ignoreListenerError);
  }
}
