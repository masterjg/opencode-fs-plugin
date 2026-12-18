import { describe, expect, it } from "vitest";
import { dialClient, expectDecision, gatedSession, sendPending, session, settle } from "./relay-control-session-support.js";
import { magic0, magic1, magic1n, magic4, magic5, magic9n } from "../magic-numbers.js";
import { delay } from "./relay-control-deferred.js";
import { eachSequential } from "../../src/core/sequential.js";
import { pathExists } from "../helpers.js";
import { request } from "./relay-control-codec.js";

const singleConnectionCase = async function singleConnectionCase(): ((Promise<void>)) {
  const { server, client: first } = await session();
  const second = await dialClient(server);
  await second.expectClose();
  first.send(request(magic1n, "still.test"));
  await expectDecision(first, magic1n, magic1, "allowed");
  first.destroy();
  await first.expectClose();
  await delay(magic5);
  await (await dialClient(server)).expectClose();
};

const cleanCloseCase = async function cleanCloseCase(): ((Promise<void>)) {
  const { gate, server, client } = await gatedSession();
  const socketPath: string = server.socketPath;
  await sendPending(client, server, magic1n, "pending.test");
  await server.close();
  await client.expectClose();
  await settle(gate, server);
  expect(await pathExists(socketPath)).toBe(false);
  await server.close();
};

const splitFramesCase = async function splitFramesCase(): ((Promise<void>)) {
  const { client } = await session();
  const frame: Buffer = request(magic9n, "partial.test");
  const chunks: Buffer[] = [
    (frame.subarray(magic0, magic1)),
    (frame.subarray(magic1, magic4)),
    (frame.subarray(magic4, -magic1)),
    (frame.subarray(-magic1)),
  ];
  await eachSequential(chunks.slice(magic0, -magic1), async (chunk): ((Promise<void>)) => {
    client.send(chunk);
    await delay(magic5);
  });
  client.send(chunks.at(-magic1) ?? frame);
  await expectDecision(client, magic9n, magic1, "allowed");
};

const CASES: readonly (readonly [string, () => ((Promise<void>))])[] = [
  ([("accepts only one control connection for the run"), (singleConnectionCase)]),
  ([("closes cleanly with a pending decision"), (cleanCloseCase)]),
  ([("handles frames split across socket chunks"), (splitFramesCase)]),
];

describe("RelayControlServer framing", () : ((void)) => {
  for (const [name, run] of CASES) {it(name, run);}
});
