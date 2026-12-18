import * as net from "node:net";
import { magic0, magic1, magic1000, magic2000, magic4 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

/** A connected control socket that surfaces length-prefixed server frames. */
export interface FrameLink {
  destroy: () => void;
  nextFrame: (timeoutMs?: (number)) => Promise<Buffer>;
  send: (bytes: (DeepReadonly<Buffer>)) => void;
  waitClosed: (timeoutMs?: (number)) => Promise<void>;
}

/** Consumes the next buffered frame, or undefined once the link ends. */
type FrameSink = (frame: (DeepReadonly<Buffer | undefined>)) => void;

/**
 * Marries a pending promise to a deadline.
 *
 * @param pending - Pending operation.
 * @param timeoutMs - Deadline in milliseconds.
 * @param reason - Error message on timeout.
 * @returns The operation result.
 */
const within = async function within<T>(pending: (DeepReadonly<Promise<T>>), timeoutMs: (number), reason: (string)): Promise<T> {
  return await Promise.race([
    pending,
    sleep(timeoutMs, NO_VALUE, { ref: false }).then((): never => {
      throw new Error(reason);
    }),
  ]);
};

/** Frame-aware wrapper around a connected control socket. */
class ControlLink implements FrameLink {
  private readonly buffered: Buffer<ArrayBuffer>[] = [];
  private carry: Buffer<ArrayBuffer> = Buffer.alloc(magic0);
  private readonly close: PromiseWithResolvers<unknown> = Promise.withResolvers<unknown>();
  private ended: boolean = false;
  private readonly sinks: FrameSink[] = [];
  private readonly socket: DeepReadonly<net.Socket>;

  /**
   * Attaches frame parsing listeners to the socket.
   *
   * @param socket - Connected control socket.
   */
  public constructor(socket: (DeepReadonly<net.Socket>)) {
    this.socket = socket;
    socket.on("data", (piece: (DeepReadonly<Buffer>)): void => { this.pushPiece(piece); });
    socket.on("close", (): void => { this.onClose(); });
    socket.on("error", (): void => {
      // Socket errors surface as the close event.
    });
  }

  /** Destroys the underlying socket. */
  public destroy(): void {
    this.socket.destroy();
  }

  /**
   * Waits for the next complete frame.
   *
   * @param timeoutMs - Deadline in milliseconds.
   * @returns The next frame.
   */
  public async nextFrame(timeoutMs: (number) = magic2000): Promise<Buffer> {
    const cached: Buffer<ArrayBuffer> | undefined = this.buffered.shift();
    if (cached !== NO_VALUE) {return cached;}
    if (this.ended) {throw new Error("control link closed");}
    let waiter!: FrameSink;
    const frame: Promise<Buffer> = new Promise<Buffer>((resolve: ((value: (DeepReadonly<Buffer>)) => void), reject: ((reason?: (unknown)) => void)) : void => {
      waiter = (incoming: (DeepReadonly<Buffer | undefined>)): void => {
        if (incoming === NO_VALUE) {reject(new Error("control link closed"));}
        else {resolve(incoming);}
      };
      this.sinks.push(waiter);
    });
    try {
      return await within(frame, timeoutMs, "timed out waiting for a control frame");
    } finally {
      const at: number = this.sinks.indexOf(waiter);
      if (at >= magic0) {this.sinks.splice(at, magic1);}
    }
  }

  /**
   * Sends raw bytes.
   *
   * @param bytes - Bytes to send.
   */
  public send(bytes: (DeepReadonly<Buffer>)): void {
    this.socket.write(bytes);
  }

  /**
   * Waits for the server to close the link.
   *
   * @param timeoutMs - Deadline in milliseconds.
   */
  public async waitClosed(timeoutMs: (number) = magic1000): Promise<void> {
    if (this.ended) {return;}
    await within(this.close.promise, timeoutMs, "control link did not close");
  }

  /** Marks the link closed and wakes every waiter. */
  private onClose(): void {
    this.ended = true;
    this.close.resolve(NO_VALUE);
    for (const sink of this.sinks.splice(magic0)) {sink(NO_VALUE);}
  }

  /**
   * Parses one socket chunk and dispatches complete frames.
   *
   * @param piece - Newly received bytes.
   */
  private pushPiece(piece: (DeepReadonly<Buffer>)): void {
    const view: Buffer<ArrayBuffer> = Buffer.concat([this.carry, piece]);
    let cursor: number = 0;
    while (view.length - cursor >= magic4) {
      const width: number = view.readUInt32BE(cursor);
      const stop: number = cursor + magic4 + width;
      if (stop > view.length) {break;}
      const frame: Buffer<ArrayBuffer> = view.subarray(cursor + magic4, stop);
      const sink: FrameSink | undefined = this.sinks.shift();
      if (sink === NO_VALUE) {this.buffered.push(frame);}
      else {sink(frame);}
      cursor = stop;
    }
    this.carry = view.subarray(cursor);
  }
}

/**
 * Opens a fresh client link to the control socket.
 *
 * @param socketPath - Control socket path.
 * @returns The frame link.
 */
export const connectLink = async function connectLink(socketPath: (string)): Promise<FrameLink> {
  const socket: net.Socket = net.createConnection(socketPath);
  const link: FrameLink = new ControlLink(socket);
  await once(socket, "connect");
  return link;
};
