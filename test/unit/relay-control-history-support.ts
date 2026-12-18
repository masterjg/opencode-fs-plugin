import { connectLink, type FrameLink } from "./relay-control-history-link.js";
import { encodeFrame, RELAY_HELLO } from "../../src/core/relay-protocol.js";
import { magic0, magic0x10, magic0x92, magic1, magic2, magic443, magic64, magic7, magic7n, magic9 } from "../magic-numbers.js";
import { RELAY_CONTROL_DECIDED_HISTORY, RelayControlServer } from "../../src/core/relay-control.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { expect } from "vitest";
import { makeRoot } from "../helpers.js";

/** A started control server together with its handshaken link. */
export interface HistorySession {
  link: FrameLink;
  server: RelayControlServer;
}

/** A fixed protocol-v1 HELLO frame for run 7 and pid 4242. */
const HELLO_FRAME: Buffer = encodeFrame(
  Buffer.from([RELAY_HELLO, magic1, magic0, magic0, magic0, magic0, magic0, magic0, magic0, magic7, magic0, magic0, magic0x10, magic0x92]),
);

/**
 * Encodes one decision request for a synthetic host.
 *
 * @param id - Decision flow id.
 * @returns Encoded request frame.
 */
export const decide = function decide(id: bigint): Buffer {
  return encodeDecisionRequest({ id, port: magic443, proto: magic1, resource: `h${id}.test` });
};

/**
 * Starts a fresh server and returns its handshaken history link.
 *
 * @param prefix - Temporary root prefix.
 * @returns The history session.
 */
export const openHistorySession = async function openHistorySession(prefix: string = "relay-history-"): Promise<HistorySession> {
  const baseDir: string = await makeRoot(prefix);
  runtimeRoots().push(baseDir);
  const server: RelayControlServer = new RelayControlServer({
    assertNetwork: async (): Promise<void> => await Promise.resolve(),
    baseDir,
    runId: magic7n,
  });
  runtimeCleanups().push(async (): Promise<void> => { await server.close(); });
  await server.start();
  const link: FrameLink = await connectLink(server.socketPath);
  runtimeCleanups().push((): void => link.destroy());
  link.send(HELLO_FRAME);
  await link.nextFrame();
  return { link, server };
};

/** Number of decisions sent per flushed batch. */
const BATCH_SIZE: number = magic64 / magic2;

/**
 * Builds inclusive ids from start through stop.
 *
 * @param start - First id.
 * @param stop - Last id.
 * @returns The ids.
 */
const idsFrom = function idsFrom(start: number, stop: number): number[] {
  const ids: number[] = [];
  for (let id: number = start; id <= stop; id += magic1) {ids.push(id);}
  return ids;
};

/**
 * Sends and verifies one batch of decisions.
 *
 * @param session - History session.
 * @param start - First id in the batch.
 * @param count - Last requested id.
 */
const runBatch = async function runBatch(session: DeepReadonly<HistorySession>, start: number, count: number): Promise<void> {
  if (start > count) {return;}
  const stop: number = Math.min(start + BATCH_SIZE - magic1, count);
  const ids: number[] = idsFrom(start, stop);
  for (const id of ids) {session.link.send(decide(BigInt(id)));}
  await eachSequential(ids, async (id: number): Promise<void> => {
    const frame: Buffer = await session.link.nextFrame();
    expect(frame.readBigUInt64BE(magic1)).toBe(BigInt(id));
    expect(frame.readUInt8(magic9)).toBe(magic1);
  });
  await runBatch(session, stop + magic1, count);
};

/**
 * Sends a decision for every id up to count and checks each verdict.
 *
 * @param session - History session.
 * @param count - Final decision id.
 */
export const runDecisions = async function runDecisions({ session, count }: DeepReadonly<{ count: number; session: HistorySession }>): Promise<void> {
  await runBatch(session, magic1, count);
  expect(session.server.pendingCount).toBe(magic0);
  expect(session.server.decidedCount).toBe(RELAY_CONTROL_DECIDED_HISTORY);
};
