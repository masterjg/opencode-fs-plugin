import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { allowNetwork, closesOn, dialClient, expectMode, expectStartFailure, handshake, makeServer, manualServer, tempRoot } from "./relay-control-session-support.js";
import { describe, expect, it } from "vitest";
import { frameOf, helloPayload, request } from "./relay-control-codec.js";
import { magic0, magic0o600, magic0o700, magic0x01, magic0x10, magic0x100000000, magic1, magic120, magic1n, magic1p5, magic2, magic20, magic2n, magic3, magic4, magic4242, magic500, magic64n, magic7n, magic8n, magic9 } from "../magic-numbers.js";
import { RELAY_CONTROL_MAX_INFLIGHT, RelayControlServer } from "../../src/core/relay-control.js";
import { pathExists } from "../helpers.js";
import { runtimeCleanups } from "../setup-runtime.js";

const directoryCase = ((async function directoryCase(): Promise<void> {
  const server: RelayControlServer = (await (makeServer()));
  const socketPath: string = server.socketPath;
  const dir: string = (path.dirname(socketPath));
  const dirStats = (await (fs.stat(dir)));
  const socketStats = (await (fs.stat(socketPath)));
  ((expect((dirStats.isDirectory()))).toBe(true));
  ((expect((socketStats.isSocket()))).toBe(true));
  (expectMode(dirStats, magic0o700));
  (expectMode(socketStats, magic0o600));
  ((expect(server.pendingCount)).toBe(magic0));
  (await (server.close()));
  ((expect(server.socketPath)).toBe(""));
  ((expect(server.pendingCount)).toBe(magic0));
  ((expect((await (Promise.all(([(pathExists(socketPath)), (pathExists(dir))])))))).toEqual(([false, false])));
  (await (server.close()));
}));

const tmpdirCase = ((async function tmpdirCase(): Promise<void> {
  const server: RelayControlServer = (manualServer());
  const socketPath: string = (await (server.start()));
  ((runtimeCleanups()).push(async (): Promise<void> => { (await (server.close())); }));
  ((expect((path.resolve((path.dirname((path.dirname(socketPath)))))))).toBe((path.resolve((os.tmpdir())))));
  const ack = (await (handshake((await (dialClient(server))), magic1n)));
  ((expect(ack.maxInflight)).toBe(RELAY_CONTROL_MAX_INFLIGHT));
}));

const secondStartCase = ((async function secondStartCase(): Promise<void> {
  const server: RelayControlServer = (await (makeServer()));
  (await ((expect((server.start()))).rejects.toMatchObject(({ code: "exists" }))));
  const idle: RelayControlServer = (manualServer());
  const before: readonly number[] = ([idle.pendingCount, idle.decidedCount]);
  (await (idle.close()));
  ((expect(({ before, socketPath: idle.socketPath }))).toEqual(({ before: ([magic0, magic0]), socketPath: "" })));
}));

const numericOptionsCase = ((async function numericOptionsCase(): Promise<void> {
  (await (Promise.resolve()));
  const base: { assertNetwork: () => Promise<void> } = ({ assertNetwork: allowNetwork });
  for (const runId of [-magic1n, magic2n ** magic64n]) {
    ((expect(() : RelayControlServer => new RelayControlServer(({ ...base, runId })))).toThrow(/unsigned 64-bit/u));
  }
  for (const maxInflight of [magic1p5, magic0, magic0x100000000]) {
    ((expect(() : RelayControlServer => new RelayControlServer(({ ...base, maxInflight, runId: magic1n })))).toThrow(/maxInflight/u));
  }
}));

const missingDirCase = ((async function missingDirCase(): Promise<void> {
  (await (expectStartFailure((path.join((await (tempRoot())), "missing")))));
}));

const unusableSocketCase = ((async function unusableSocketCase(): Promise<void> {
  const baseDir: string = (path.join((await (tempRoot())), ("x".repeat(magic120))));
  (await (fs.mkdir(baseDir)));
  (await (expectStartFailure(baseDir)));
  ((expect((await (fs.readdir(baseDir))))).toEqual(([])));
}));

const acknowledgedHelloCase = ((async function acknowledgedHelloCase(): Promise<void> {
  const server: RelayControlServer = (await (makeServer(({ maxInflight: magic3 }))));
  const ack = (await (handshake((await (dialClient(server))), magic7n, magic4242)));
  ((expect(ack)).toEqual(({ maxInflight: magic3, protocol: magic1, runId: magic7n, type: magic4, version: magic1 })));
}));

const missingHelloCase = ((async function missingHelloCase(): Promise<void> {
  const server: RelayControlServer = (await (makeServer(({ handshakeTimeoutMs: magic20 }))));
  (await (((await (dialClient(server)))).expectClose(magic500)));
}));

const badHelloCase = ((async function badHelloCase(): Promise<void> {
  const badHellos: Buffer[] = ([(helloPayload(magic7n, magic1, magic2)), (helloPayload(magic8n)), (Buffer.concat(([(helloPayload()), (Buffer.from(([magic0])))])))]);
  (await (closesOn(badHellos, false, true)));
}));

const duplicateHelloCase = ((async function duplicateHelloCase(): Promise<void> {
  (await (closesOn(([(helloPayload())]), true, true)));
}));

const requestBeforeHelloCase = ((async function requestBeforeHelloCase(): Promise<void> {
  (await (closesOn(([(request(magic1n, "example.com"))]), false, false)));
}));

const malformedFramesCase = ((async function malformedFramesCase(): Promise<void> {
  const frames: Buffer[] = ([
    (Buffer.from(([magic0, magic0, magic0, magic0]))),
    (Buffer.from(([magic0, magic0, magic0x10, magic0x01]))),
    (frameOf((Buffer.from(([magic9]))))),
    (frameOf((Buffer.from(([magic1, magic0, magic0]))))),
  ]);
  (await (closesOn(frames, true, false)));
}));

const CASES: readonly (readonly [string, () => Promise<void>])[] = ([
  (["creates a private per-run socket directory and removes it", directoryCase]),
  (["uses os.tmpdir and the default inflight limit", tmpdirCase]),
  (["rejects a second start and allows close before start", secondStartCase]),
  (["validates run ids and numeric options", numericOptionsCase]),
  (["cleans up when the directory cannot be created", missingDirCase]),
  (["cleans up when the socket path is unusable", unusableSocketCase]),
  (["acknowledges a matching HELLO", acknowledgedHelloCase]),
  (["closes a connection that never sends HELLO", missingHelloCase]),
  (["closes on a bad HELLO version, run id, or length", badHelloCase]),
  (["closes on a duplicate HELLO", duplicateHelloCase]),
  (["rejects DECIDE_REQ before HELLO", requestBeforeHelloCase]),
  (["closes on malformed frames", malformedFramesCase]),
]);

(describe("RelayControlServer", () : void => {
  for (const [name, run] of CASES) {(it(name, run));}
}));
