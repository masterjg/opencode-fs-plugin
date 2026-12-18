import * as net from "node:net";
import * as path from "node:path";
import { closeServer, type ControlSession, DIR_PREFIX, ignoreListenerError, listenServer, RELAY_CONTROL_DECIDED_HISTORY, RELAY_CONTROL_MAX_INFLIGHT, type RelayControlOptions, SOCKET_NAME } from "./relay-control-helpers.js";
import { errorMessage, FsError } from "./errors.js";
import { OCTAL_600, OCTAL_700 } from "./numbers-base.js";
import assert from "node:assert/strict";
import type { DeepReadonly } from "./readonly.js";
import { fs } from "./runtime.js";
import { RelayControlSession } from "./relay-control-session.js";
import { ZERO } from "./numbers.js";

export { RELAY_CONTROL_DECIDED_HISTORY, RELAY_CONTROL_MAX_INFLIGHT, type RelayControlOptions };

/**
 * A fail-closed per-run network decision server for procage's relay control
 * client. It listens on a private Unix SOCK_STREAM socket in a fresh 0700
 * directory, accepts exactly one connection for the run, and answers only
 * DECIDE_REQ messages with a permission verdict.
 */
export class RelayControlServer extends RelayControlSession {
  /**
   * @param options - Server options.
   */
  public constructor(options: RelayControlOptions) {
    super(options);
  }

  /**
   * @returns Recent completed ids kept for replay rejection.
   */
  public get decidedCount(): number {
    const decided: Map<bigint, true> | undefined = this.session?.decided;
    return decided?.size ?? ZERO;
  }

  /** @returns Number of decisions currently awaiting a permission result. */
  public get pendingCount(): number {
    return this.session?.active.size ?? ZERO;
  }

  /**
   * Stop listening, close the control link, and remove the socket directory.
   *
   * @returns Resolves once closed.
   */
  public async close(): Promise<void> {
    if (!this.started) {return;}
    this.started = false;
    const session: ControlSession | undefined = this.session;
    if (typeof session !== "undefined") {this.endSession(session);}
    const server: net.Server | undefined = this.server;
    assert(typeof server !== "undefined");
    await closeServer(server);
    const dir: string = this.dir;
    this.dir = "";
    await fs.rm(dir, { force: true, recursive: true });
    this.socketPath = "";
  }

  /**
   * Create the private directory, bind the socket, and begin listening.
   *
   * @returns The socket path.
   */
  public async start(): Promise<string> {
    if (this.started) {
      throw new FsError("relay control server is already started.", "exists");
    }
    this.started = true;
    let dir: string = "";
    try {
      dir = await fs.mkdtemp(path.join(this.baseDir, DIR_PREFIX));
      await fs.chmod(dir, OCTAL_700);
      const socketPath: string = path.join(dir, SOCKET_NAME);
      const server: net.Server = net.createServer((socket: DeepReadonly<net.Socket>) : void => { this.accept(socket); });
      server.on("error", ignoreListenerError);
      this.server = server;
      await listenServer(server, socketPath);
      await fs.chmod(socketPath, OCTAL_600);
      this.dir = dir;
      this.socketPath = socketPath;
      return socketPath;
    } catch (error: unknown) {
      await this.abortStart(dir);
      throw new FsError(`relay control server failed to start: ${errorMessage(error)}`, "io");
    }
  }
}
