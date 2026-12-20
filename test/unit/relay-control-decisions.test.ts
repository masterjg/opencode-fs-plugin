import { type Deferred, deferred, delay, eventually, gatedNetwork, gateFor } from "./relay-control-deferred.js";
import { describe, expect, it } from "vitest";
import { expectDecision, gatedSession, sendPending, session, settle } from "./relay-control-session-support.js";
import { magic0, magic1, magic10, magic10n, magic1n, magic2, magic20, magic20n, magic2n, magic3n, magic443, magic4n, magic5, magic53, magic5n, magic9n } from "../magic-numbers.js";
import { eachSequential } from "../../src/core/sequential.js";
import { request } from "./relay-control-codec.js";

/** Creates an empty gate map. */
const gateMap = (): Map<string, Deferred<void>> => new Map<string, Deferred<void>>();

const allowedDecisionsCase = (async function allowedDecisionsCase(): Promise<void> {
  const seen: string[] = [];
  const opened = await session({
    assertNetwork: async (resource: string): Promise<void> => {
      await Promise.resolve();
      seen.push(resource);
      if (resource === ("blocked.test")) {throw new Error(("blocked by policy"));}
      if (resource === ("empty.test")) {throw Object.assign(new Error(("")), { name: ("") });}
    },
  });
  const rulings: readonly (readonly [bigint, string, number, string, number, typeof magic1 | typeof magic2])[] = [
    [magic1n, ("example.com"), magic1, ("allowed"), magic443, magic1],
    [magic2n, ("blocked.test"), magic0, ("blocked by policy"), magic443, magic1],
    [magic3n, ("empty.test"), magic0, ("permission denied"), magic53, magic2],
    [magic4n, ("2001:db8::1"), magic1, ("allowed"), magic443, magic1],
    [magic5n, ("registry.npmjs.org"), magic1, ("allowed"), magic53, magic2],
  ];
  await eachSequential(rulings, async ([id, resource, verdict, reason, port, proto]): Promise<void> => {
    opened.client.send(request(id, resource, port, proto));
    await expectDecision(opened.client, id, verdict, reason);
  });
  expect(seen).toEqual([("example.com"), ("blocked.test"), ("empty.test"), ("2001:db8::1"), ("registry.npmjs.org")]);
  expect([opened.server.pendingCount, opened.server.decidedCount]).toEqual([magic0, magic5]);
});

const concurrentCase = ((((async (): Promise<void> => {
  const gates = gateMap();
  const { server, client } = await session({ assertNetwork: gatedNetwork(gates) });
  client.send(Buffer.concat([request(magic10n, ("a.test")), request(magic20n, ("b.test"))]));
  await eventually((): boolean => gates.size === magic2);
  expect(server.pendingCount).toStrictEqual(magic2);
  gateFor(gates, ("b.test")).resolve();
  await expectDecision(client, magic20n, magic1, ("allowed"));
  gateFor(gates, ("a.test")).reject(new Error(("nope")));
  await expectDecision(client, magic10n, magic0, ("nope"));
  expect(server.pendingCount).toBe(magic0);
}))));

const boundsInflightCase = async function boundsInflightCase(): Promise<void> {
  const gates: Map<string, Deferred<void>> = new Map<string, Deferred<void>>();
  const seen: string[] = [];
  const { server, client } = await session({ assertNetwork: gatedNetwork(gates, (resource: string): void => { seen.push(resource); }), maxInflight: magic1 });
  await sendPending(client, server, magic1n, ("first.test"));
  client.send(request(magic2n, ("second.test")));
  await expectDecision(client, magic2n, magic0, ("inflight limit"));
  expect(seen).toEqual([("first.test")]);
  const firstGate: Deferred<void> = gateFor(gates, ("first.test"));
  firstGate.resolve();
  await (expectDecision(client, magic1n, magic1, ("allowed")));
};

const timeoutCase = async (): Promise<void> => {
  const slow: Deferred<void> = deferred();
  const { server, client } = await session({
    assertNetwork: async (resource: string): Promise<void> => {
      if (resource === ("slow.test")) {
        await slow.promise;
        return;
      }
      await Promise.resolve();
    },
    requestTimeoutMs: magic20,
  });
  client.send(request(magic1n, ("slow.test")));
  await expectDecision(client, magic1n, magic0, ("decision timeout"));
  slow.resolve();
  await delay(magic10);
  expect(client.pendingFrames).toStrictEqual(magic0);
  expect(server.pendingCount).toBe(magic0);
  client.send(request(magic2n, ("fast.test")));
  await expectDecision(client, magic2n, magic1, ("allowed"));
};
const duplicateStaleCase = ((async function duplicateStaleCase(): Promise<void> {
  const { gate, server, client } = await gatedSession();
  await sendPending(client, server, magic1n, ("first.test"));
  const duplicate: Buffer = request(magic1n, ("first.test"));
  client.send(duplicate);
  await client.expectClose();
  await settle(gate, server);
  const stale = await session();
  stale.client.send(request(magic9n, ("once.test")));
  await expectDecision(stale.client, magic9n, magic1, ("allowed"));
  stale.client.send(request(magic9n, ("once.test")));
  await stale.client.expectClose();
}));

const lostLinkCase = ((async (): Promise<void> => {
  const run = await gatedSession();
  await sendPending(run.client, run.server, magic1n, ("pending.test"));
  run.client.destroy();
  await run.client.expectClose();
  await eventually((): boolean => run.server.pendingCount === magic0);
  await settle(run.gate, run.server);
}));

type CaseRow = readonly [string, () => Promise<void>];
const CASES: readonly CaseRow[] = [
  [("allows and denies decisions using only the resource"), allowedDecisionsCase],
  [("handles concurrent out-of-order decisions"), concurrentCase],
  [("bounds in-flight decisions"), boundsInflightCase],
  [("denies on timeout and ignores a late permission result"), timeoutCase],
  [("rejects duplicate in-flight and stale decision ids"), duplicateStaleCase],
  [("denies pending decisions when the control link is lost"), lostLinkCase],
];

describe(("RelayControlServer decisions"), () : void => {
  for (const [name, run] of CASES) {it(name, run);}
});
