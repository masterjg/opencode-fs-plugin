import { type Deferred, deferred, delay, eventually } from "./relay-control-deferred.js";
import { helloPayload, parseAck, parseDecision, request } from "./relay-control-codec.js";
import { magic0, magic0o1000, magic1, magic1n, magic2, magic4242, magic5, magic7n } from "../magic-numbers.js";
import { type RelayControlOptions, RelayControlServer } from "../../src/core/relay-control.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import { Client } from "./relay-control-client.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { expect } from "vitest";
import { makeRoot } from "../helpers.js";
import type { Stats } from "node:fs";

export type ServerOptions = Partial<RelayControlOptions>;

/** Network assertion that allows every resource. */
export const allowNetwork = async (): Promise<void> => await Promise.resolve();

const DEFAULT_OPTIONS: ServerOptions = { assertNetwork: allowNetwork };

/** Creates a temporary base directory tracked for teardown. */
export const tempRoot = (async (): Promise<string> => {
  const root: string = await makeRoot("relay-control-");
  runtimeRoots().push(root);
  return (root);
});

/** Starts a relay control server in a fresh temporary base directory. */
export const makeServer = async (options: ServerOptions = DEFAULT_OPTIONS): Promise<RelayControlServer> => {
  const baseDir: string = await tempRoot();
  const config: RelayControlOptions = { assertNetwork: allowNetwork, baseDir, runId: magic7n, ...options };
  const server: RelayControlServer = new RelayControlServer(config);
  runtimeCleanups().push(async (): Promise<void> => {
    await server.close();
  });
  await server.start();
  return server;
};

/** Creates an unmanaged server with the default allow-all assertion. */
export const manualServer = (runId: bigint = magic1n): RelayControlServer => new RelayControlServer({ assertNetwork: allowNetwork, runId });

/** Dials a server from the test client. */
export const dialClient = async (server: DeepReadonly<{ readonly socketPath: string }>): Promise<Client> => await Client.dial(server);

/** Sends HELLO and returns the decoded ACK. */
export const handshake = async (client: DeepReadonly<Client>, runId: bigint = magic7n, pid: number = magic4242): Promise<ReturnType<typeof parseAck>> => {
  client.sendPayload(helloPayload(runId, pid));
  return parseAck(await client.next());
};

/** Starts a server, connects a client, and completes the HELLO handshake. */
export const session = async (options: ServerOptions = DEFAULT_OPTIONS): Promise<{ client: Client; server: RelayControlServer }> => {
  const server: RelayControlServer = await makeServer(options);
  const client: Client = await dialClient(server);
  await handshake(client);
  return { client, server };
};

/** Starts a session whose permission gate stays pending until released. */
export const gatedSession = async (): Promise<{ client: Client; gate: Deferred<void>; server: RelayControlServer }> => {
  const gate: Deferred<void> = deferred();
  const opts: ServerOptions = { assertNetwork: async (): Promise<void> => await gate.promise };
  const { server, client } = await session(opts);
  return { client, gate, server };
};

const decision = async (client: DeepReadonly<Client>): Promise<ReturnType<typeof parseDecision>> => parseDecision(await client.next());

/** Asserts the next decision frame. */
export const expectDecision = (async function expectDecision(client: DeepReadonly<Client>, id: bigint, verdict: number, reason: string): Promise<void> {
  expect(await decision(client)).toEqual({ id, reason, type: magic2, verdict });
});

/** Sends one request and waits until the server holds it pending. */
export const sendPending = (async function sendPending(client: DeepReadonly<Client>, server: DeepReadonly<RelayControlServer>, id: bigint, resource: string): Promise<void> {
  client.send(request(id, resource));
  await eventually((): boolean => server.pendingCount === magic1);
});

/** Resolves a pending gate and asserts the server drained it. */
export const settle = (async function settle(gate: DeepReadonly<Deferred<void>>, server: DeepReadonly<RelayControlServer>): Promise<void> {
  gate.resolve();
  await delay(magic5);
  expect(server.pendingCount).toBe(magic0);
});

/** Feeds each frame to a fresh connection and expects the server to close it. */
export const closesOn = (async function closesOn(frames: DeepReadonly<readonly Buffer[]>, shake: boolean, payload: boolean): Promise<void> {
  await eachSequential(frames, async (frame): Promise<void> => {
    const server: RelayControlServer = await makeServer();
    const client: Client = await dialClient(server);
    if (shake) {await handshake(client);}
    if (payload) {client.sendPayload(frame);}
    else {client.send(frame);}
    await client.expectClose();
  });
});

/** Asserts the permission bits of a file status. */
export const expectMode = (stats: DeepReadonly<Stats>, mode: number): void => {
  expect(stats.mode % magic0o1000).toBe(mode);
};

/** Starts a server whose listen path is expected to fail. */
export const expectStartFailure = async (baseDir: string): Promise<void> => {
  const config: RelayControlOptions = { assertNetwork: allowNetwork, baseDir, runId: magic1n };
  await expect(new RelayControlServer(config).start()).rejects.toThrow(/failed to start/u);
};
