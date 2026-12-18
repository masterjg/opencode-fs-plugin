import { EIGHTEEN, FOUR, FOURTEEN, ONE, SIX, TEN, TWO, ZERO } from "./numbers.js";
import { RELAY_HELLO, RELAY_MESSAGE_VERSION, type RelayHello, WIRE } from "./relay-wire.js";
import { assertFrameLength } from "./relay-validate.js";
import type { DeepReadonly } from "./readonly.js";
import { RelayProtocolError } from "./relay-errors.js";

const HELLO_ACK_HEAD: Buffer = Buffer.from(([WIRE.frame.ack, WIRE.version.message, ZERO, ZERO, ZERO, WIRE.version.protocol]));
/**
 * Wrap one payload in the length prefix.
 *
 * @param payload - Payload bytes.
 * @returns The framed payload.
 */
export const encodeFrame = function encodeFrame(payload: DeepReadonly<Buffer>): Buffer {
  assertFrameLength((payload.length));
  const frame: Buffer<ArrayBuffer> = Buffer.allocUnsafe((FOUR + payload.length));
  frame.writeUInt32BE((payload.length), (ZERO));
  payload.copy((frame), (FOUR));
  return frame;
};

/**
 * Read and validate the length prefix from a complete 4-byte header.
 *
 * @param header - First four bytes of a frame.
 * @returns The payload length that follows.
 */
export const readFrameLength = function readFrameLength(header: DeepReadonly<Buffer>): number {
  if (header.length < FOUR) {
    throw new RelayProtocolError(("relay frame header is incomplete"));
  }
  const length: number = header.readUInt32BE((ZERO));
  assertFrameLength((length));
  return length;
};

/**
 * Incremental frame parser. A socket may deliver a header or payload in any
 * number of chunks, and several frames may arrive in one chunk.
 */
export class RelayFrameReader {
  private buffer: Buffer = Buffer.alloc((ZERO));

  /**
   * @param chunk - Bytes just read from the socket.
   * @returns Every frame that is now complete, in arrival order.
   */
  public push(chunk: DeepReadonly<Buffer>): Buffer[] {
    this.buffer = this.buffer.length === ZERO ? chunk : Buffer.concat(([this.buffer, chunk]));
    const frames: Buffer[] = [];
    for (;;) {
      if (this.buffer.length < FOUR) {break;}
      const length: number = readFrameLength((this.buffer.subarray((ZERO), (FOUR))));
      if (this.buffer.length < length + FOUR) {break;}
      frames.push((this.buffer.subarray((FOUR), (length + FOUR))));
      this.buffer = this.buffer.subarray((length + FOUR));
    }
    return frames;
  }
}

/**
 * Decodes the fixed-size HELLO frame that opens a control connection. The
 * version byte must match the envelope version this build speaks.
 *
 * @param payload - Complete HELLO payload.
 * @returns The announced version, run id, and pid.
 */
export const decodeHello = function decodeHello(payload: DeepReadonly<Buffer>): RelayHello {
  if (payload.length === ZERO || payload.readUInt8((ZERO)) !== RELAY_HELLO) {
    throw new RelayProtocolError(("HELLO payload has an unexpected message type"));
  }
  if (payload.length !== FOURTEEN) {
    throw new RelayProtocolError((`HELLO payload length is ${String((payload.length))}, expected 14`));
  }
  const version: number = payload.readUInt8((ONE));
  if (version !== RELAY_MESSAGE_VERSION) {
    throw new RelayProtocolError((`unsupported relay message version: ${String((version))}`));
  }
  return {
    pid: payload.readUInt32BE((TEN)),
    runId: payload.readBigUInt64BE((TWO)),
    version,
  };
};

/**
 * Encodes a relay hello acknowledgement.
 *
 * @param runId - Run id echoed from HELLO.
 * @param maxInflight - Concurrent decisions the client may have in flight.
 * @returns The framed HELLO_ACK payload.
 */
export const encodeHelloAck = function encodeHelloAck(runId: bigint, maxInflight: number): Buffer {
  const payload: Buffer<ArrayBuffer> = Buffer.allocUnsafe((EIGHTEEN));
  HELLO_ACK_HEAD.copy((payload), (ZERO));
  payload.writeUInt32BE((maxInflight), (SIX));
  payload.writeBigUInt64BE((runId), (TEN));
  return encodeFrame((payload));
};
