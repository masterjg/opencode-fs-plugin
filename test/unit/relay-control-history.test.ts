import { decide, type HistorySession, openHistorySession, runDecisions } from "./relay-control-history-support.js";
import { describe, expect, it } from "vitest";
import { magic0, magic1, magic1n, magic30000, magic64, magic9 } from "../magic-numbers.js";
import { RELAY_CONTROL_DECIDED_HISTORY } from "../../src/core/relay-control.js";

describe("RelayControlServer decision history", () : void => {
  it("stays bounded and still rejects a recent duplicate", { timeout: magic30000 }, async () : Promise<void> => {
    const { server, link }: HistorySession = await openHistorySession();
    expect(server.decidedCount).toBe(magic0);
    const total: number = RELAY_CONTROL_DECIDED_HISTORY + magic64;
    await runDecisions({ count: total, session: { link, server } });

    link.send(decide(BigInt(total)));
    await link.waitClosed();
  });

  it("forgets ids older than the window instead of growing without bound", { timeout: magic30000 }, async () : Promise<void> => {
    const { server, link }: HistorySession = await openHistorySession();
    const total: number = magic64 + RELAY_CONTROL_DECIDED_HISTORY;
    const session: HistorySession = { link, server };
    await runDecisions({ count: total, session });

    link.send(decide(magic1n));
    const frame: Buffer = await link.nextFrame();
    expect(frame.readBigUInt64BE(magic1)).toBe(magic1n);
    expect(frame.readUInt8(magic9)).toBe(magic1);
    expect(server.decidedCount).toBe(RELAY_CONTROL_DECIDED_HISTORY);
  });
});
