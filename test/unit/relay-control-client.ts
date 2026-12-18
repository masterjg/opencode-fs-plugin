import * as net from "node:net";
import { type Deferred, deferred } from "./relay-control-deferred.js";
import { magic0, magic1000, magic4 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { encodeFrame } from "../../src/core/relay-protocol.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { once } from "node:events";
import { runtimeCleanups } from "../setup-runtime.js";

interface FrameWaiter {
  reject: (((error: DeepReadonly<Error>) => ((void))));
  resolve: (((frame: DeepReadonly<Buffer>) => ((void))));
  timer: ((NodeJS.Timeout));
}

/**
 * Ignores socket errors in the test client.
 *
 * @returns Undefined.
 */
const ignoreError = function ignoreError(): ((undefined)) {
  return NO_VALUE;
};

/** Test client for the relay control socket. */
export class Client {
  private buffer: ((Buffer<ArrayBuffer>)) = Buffer.alloc(magic0);
  private closed: ((boolean)) = false;
  private readonly closePromise: ((Promise<void>));
  private readonly frames: ((Buffer[])) = [];
  private readonly resolveClose: ((() => ((void))));
  private readonly socket: ((DeepReadonly<net.Socket>));
  private waiters: ((FrameWaiter[])) = [];

  /**
   * Wraps a connected socket.
   *
   * @param socket - Connected client socket.
   */
  private constructor(socket: DeepReadonly<net.Socket>) {
    this.socket = socket;
    const close: ((PromiseWithResolvers<void>)) = Promise.withResolvers();
    this.closePromise = close.promise;
    this.resolveClose = close.resolve;
    socket.on("data", (chunk: DeepReadonly<Buffer>): ((void)) => { this.onData(chunk); });
    socket.on("close", (): ((void)) => { this.handleClose(); });
    socket.on("error", ignoreError);
  }

  /** @returns Number of unread frames. */
  public get pendingFrames(): ((number)) {
    return this.frames.length;
  }

  /**
   * Connects a client to a control socket.
   *
   * @param socketPath - Unix socket the server listens on.
   * @returns The connected client.
   */
  public static async connect(socketPath: string): ((Promise<Client>)) {
    const socket: ((net.Socket)) = net.createConnection(socketPath);
    const client: ((Client)) = new Client(socket);
    await once(socket, "connect");
    return client;
  }

  /**
   * Dials a running server and registers the client for teardown.
   *
   * @param server - Server to dial.
   * @returns The connected, cleanup-tracked client.
   */
  public static async dial(server: DeepReadonly<{ readonly socketPath: ((string)) }>): ((Promise<Client>)) {
    const client: ((Client)) = await Client.connect(server.socketPath);
    runtimeCleanups().push((): ((void)) => { client.destroy(); });
    return client;
  }

  /**
   * Destroys the underlying socket.
   */
  public destroy(): ((void)) {
    this.socket.destroy();
  }

  /**
   * Waits for the server to close the control link.
   *
   * @param timeoutMs - How long to wait for the close.
   */
  public async expectClose(timeoutMs: number = magic1000): ((Promise<void>)) {
    if (this.closed) {return;}
    const timer: ((PromiseWithResolvers<never>)) = Promise.withResolvers<never>();
    setTimeout((): ((void)) => timer.reject(new Error("control link did not close")), timeoutMs).unref();
    await Promise.race([this.closePromise, timer.promise]);
  }

  /**
   * Waits for the next frame from the server.
   *
   * @param timeoutMs - How long to wait before failing.
   * @returns The next control frame.
   */
  public async next(timeoutMs: number = magic1000): ((Promise<Buffer>)) {
    const buffered: ((Buffer | undefined)) = this.frames.shift();
    if (buffered !== NO_VALUE) {return buffered;}
    if (this.closed) {throw new Error("control link closed");}
    return await this.waitFrame(timeoutMs);
  }

  /**
   * Writes raw bytes to the socket.
   *
   * @param frame - Bytes to write.
   */
  public send(frame: DeepReadonly<Buffer>): ((void)) {
    this.socket.write(frame);
  }

  /**
   * Writes one length-prefixed frame payload.
   *
   * @param payload - Frame body without its length prefix.
   */
  public sendPayload(payload: DeepReadonly<Buffer>): ((void)) {
    this.send(encodeFrame(payload));
  }

  /**
   * Marks the link closed and rejects pending frame waiters.
   */
  private handleClose(): ((void)) {
    this.closed = true;
    this.resolveClose();
    const sourceWaiters: ((FrameWaiter[])) = this.waiters.splice(magic0);
    for (const waiter of sourceWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("control link closed"));
    }
  }

  /**
   * Buffers incoming bytes and dispatches complete frames.
   *
   * @param chunk - Bytes read from the socket.
   */
  private onData(chunk: DeepReadonly<Buffer>): ((void)) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= magic4) {
      const length: ((number)) = this.buffer.readUInt32BE(magic0);
      if (this.buffer.length < length + magic4) {break;}
      const frame: ((Buffer<ArrayBuffer>)) = this.buffer.subarray(magic4, length + magic4);
      this.buffer = this.buffer.subarray(length + magic4);
      const waiter: ((FrameWaiter | undefined)) = this.waiters.shift();
      if (waiter === NO_VALUE) {
        this.frames.push(frame);
      } else {
        clearTimeout(waiter.timer);
        waiter.resolve(frame);
      }
    }
  }

  /**
   * Queues a one-shot frame waiter that fails after the timeout.
   *
   * @param timeoutMs - How long the waiter stays armed.
   * @returns The frame delivered to the waiter.
   */
  private async waitFrame(timeoutMs: number): ((Promise<Buffer>)) {
    const pending: ((Deferred<Buffer>)) = deferred<Buffer>();
    const waiter: ((FrameWaiter)) = {
      reject: pending.reject,
      resolve: pending.resolve,
      timer: setTimeout((): ((void)) => {
        this.waiters = this.waiters.filter((entry: DeepReadonly<FrameWaiter>): ((boolean)) => entry !== waiter);
        pending.reject(new Error("timed out waiting for a control frame"));
      }, timeoutMs),
    };
    this.waiters.push(waiter);
    return await pending.promise;
  }
}
