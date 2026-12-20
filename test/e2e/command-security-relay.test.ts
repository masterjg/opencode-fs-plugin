import * as net from "node:net";
import { decodeDecisionRequest, encodeFrame, RELAY_HELLO, RelayProtocolError } from "../../src/core/relay-protocol.js";
import { magic0, magic1, magic10, magic14, magic1n, magic2, magic255, magic3000, magic4, magic4242, magic443, magic7n } from "../magic-numbers.js";
import { suite, type SuiteCase } from "./command-security-support.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { encodeDecisionRequest } from "../relay-fixtures.js";
import { expect } from "vitest";
import { once } from "node:events";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { temp } from "./command-security-support-env.js";

/** Relay control server plus the network resources it asked for. */
interface RelayLab {
  readonly seen: ((() => readonly string[]));
  readonly server: ((RelayControlServer));
}

const REJECTED: ((readonly string[])) = String.raw`*
*.example.com
a?b
a{b}
a[b]
foo[bar]
foo]
[::1
[]
[127.0.0.1]
[::1]x
[::1]:
[::1]:0
[::1]:65536
[::1]:abc
[::1]:123456
.
.example
example..com
example.com..
example.com:
example.com:abc
example.com:0
:443
a:
1:2:3
-foo
foo-
a/b
a\b
a,b
a@b
a#b`.split("\n");

/**
 * Round-trips a resource through the decision request codec.
 *
 * @param resource - Resource to round-trip.
 * @returns The decoded resource.
 */
const decoded = function decoded(resource: string): string {
  const frame: ((Buffer)) = encodeDecisionRequest({
    id: magic1n,
    port: magic443,
    proto: magic1,
    resource,
  });
  return decodeDecisionRequest(frame.subarray(magic4)).resource;
};

/**
 * Starts a relay control server and records its network assertions.
 *
 * @param baseDir - Control socket directory.
 * @returns The server and seen resources.
 */
const relayLab = async function relayLab(baseDir: string): Promise<RelayLab> {
  let seen: ((string[])) = [];
  const server: ((RelayControlServer)) = new RelayControlServer({
    assertNetwork: async (value: string): Promise<void> => {
      await Promise.resolve();
      seen = [...seen, (value)];
    },
    baseDir,
    runId: magic7n,
  });
  await server.start();
  return { seen: (): readonly string[] => seen, server };
};

/**
 * Connects one socket to the relay control path.
 *
 * @param socketPath - Control socket path.
 * @returns The connected socket.
 */
const controlSocket = async function controlSocket(socketPath: string): Promise<net.Socket> {
  const socket: ((net.Socket)) = net.createConnection(socketPath);
  socket.on("error", (): void => {
    // Expected on teardown.
  });
  await once(socket, "connect");
  return socket;
};

/**
 * Sends the relay hello frame and waits for its acknowledgement.
 *
 * @param socket - Connected control socket.
 * @returns Nothing.
 */
const sendHello = async function sendHello(socket: DeepReadonly<net.Socket>): Promise<void> {
  const hello: ((Buffer)) = Buffer.alloc(magic14);
  hello.set([(RELAY_HELLO), (magic1)], magic0);
  hello.writeBigUInt64BE(magic7n, magic2);
  hello.writeUInt32BE(magic4242, magic10);
  socket.write(encodeFrame(hello));
  await once(socket, "data");
};

/**
 * Waits until the relay closes the socket or fails after a timeout.
 *
 * @param socket - Connected control socket.
 * @param timeoutMs - Maximum wait in milliseconds.
 * @returns Nothing.
 */
const awaitClose = async function awaitClose(socket: DeepReadonly<net.Socket>, timeoutMs: number = magic3000): Promise<void> {
  await new Promise<void>((resolve, reject): void => {
    const timer: NodeJS.Timeout = setTimeout((): void => {
      reject(new Error("relay did not close"));
    }, timeoutMs);
    timer.unref();
    socket.once("close", (): void => {
      clearTimeout(timer);
      resolve();
    });
  });
};

/**
 * Sends one wildcard resource and expects the relay to close without granting.
 *
 * @param resource - Resource to request.
 * @returns Nothing.
 */
const runGlob = async function runGlob(resource: string): Promise<void> {
  const baseDir: ((string)) = await temp("fs-relay-glob-");
  const lab: ((RelayLab)) = await relayLab(baseDir);
  try {
    const socket: ((net.Socket)) = await controlSocket(lab.server.socketPath);
    await sendHello(socket);
    socket.write(encodeDecisionRequest({ id: magic1n, port: magic443, proto: magic1, resource }));
    await awaitClose(socket);
    expect(lab.seen()).toEqual([]);
  } finally {
    await lab.server.close();
  }
};

const CASES: ((readonly SuiteCase[])) = [
  ([("accepts DNS, host:port, IPv4, bare IPv6 and bracketed IPv6 Host forms"), ((): void => {
    const accepted: ((readonly string[])) = [...String.raw`example.com
example.com.
example.com:443
example.com:65535
localhost
localhost:8080
127.0.0.1
127.0.0.1:80
2001:db8::1
::1
[::1]
[::1]:443
[2001:db8::1]:8443
[::ffff:192.0.2.1]
_service._tcp.example.com
xn--bcher-kva.example
EXAMPLE.COM`.split("\n"), ("a".repeat(magic255))];
    for (const resource of accepted) {expect(decoded(resource)).toBe(resource);}
  })]),
  ([("rejects glob and malformed resource syntax"), ((): void => {
    for (const resource of REJECTED) {
      expect((): string => decoded(resource)).toThrow(RelayProtocolError);
    }
  })]),
  ([("closes the control link without asking for a wildcard grant"), (async (): Promise<void> => {
    await eachSequential([("*"), ("*.example.com")], async (resource: string): Promise<void> => {
      await runGlob(resource);
    });
  })]),
];

suite("relay resource validation", CASES);
