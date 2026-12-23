import * as net from 'node:net';
import {
  magic0,
  magic1,
  magic3000,
  magic5000,
  magic8000,
  magic8080,
  magic8888,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { PRIVATE_IPV4 } from './command-support-cli-net-ip.js';

/** Ports the relay sniffs as HTTP; the fixture falls back to an ephemeral one. */
const HTTP_PORTS: readonly number[] = [
  magic8080,
  magic8000,
  magic8888,
  magic3000,
  magic5000,
];

/** Bound local HTTP fixture used by the relay tests. */
export interface LocalFixture {
  readonly address: string;
  readonly close: () => Promise<void>;
  readonly connections: () => number;
  readonly port: number;
}

/**
 * Extracts the bound address from a listening server.
 *
 * @param server - Listening TCP server.
 * @returns The bound address info.
 */
const addressOf = (server: DeepReadonly<net.Server>): net.AddressInfo => {
  const bound: string | net.AddressInfo | null = server.address();
  if (bound === null || typeof bound === 'string') {
    throw new Error('local fixture has no TCP address');
  }
  return bound;
};

/**
 * Starts listening on an address and port.
 *
 * @param server - Server to start.
 * @param address - Interface address.
 * @param port - Port to bind.
 * @returns Whether the bind succeeded.
 */
const listenServer = async (
  server: DeepReadonly<net.Server>,
  address: string,
  port: number,
): Promise<boolean> => await new Promise<boolean>((resolve): void => {
  const onError = function onError(): void {
    server.off('error', onError);
    resolve(false);
  };
  server.once('error', onError);
  server.once('listening', (): void => {
    server.off('error', onError);
    resolve(true);
  });
  server.listen({ host: address, port });
});

/**
 * Tries each candidate port in order.
 *
 * @param address - Interface address.
 * @param ports - Candidate ports.
 * @param index - Current candidate index.
 * @param make - Server factory.
 * @returns The bound server and port, or undefined.
 */
const tryPorts = async (
  address: string,
  ports: readonly number[],
  index: number,
  make: () => net.Server,
): Promise<{ port: number; server: net.Server } | undefined> => {
  const port: number | undefined = ports[index];
  if (port === NO_VALUE) {
    return NO_VALUE;
  }
  const candidate: net.Server = make();
  if (await listenServer(
    candidate,
    address,
    port,
  )) {
    return { port: addressOf(candidate).port, server: candidate };
  }
  candidate.close();
  return await tryPorts(
    address,
    ports,
    index + magic1,
    make,
  );
};

/** Builds a local HTTP listener that tracks accepted sockets. */
const fixtureListener = (
  sockets: DeepReadonly<Set<DeepReadonly<net.Socket>>>,
  onConnect: () => void,
): net.Server => {
  const listener: net.Server = net.createServer((socket: DeepReadonly<net.Socket>): void => {
    onConnect();
    sockets.add(socket);
    socket.on('close', (): void => {
      sockets.delete(socket);
    });
    socket.on('error', (): void => {
      sockets.delete(socket);
    });
    socket.once('data', (): void => {
      socket.end('HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    });
    socket.resume();
  });
  listener.on('error', (): void => {
    sockets.clear();
  });
  return listener;
};

/** Closes a local fixture server and destroys its sockets. */
const closeFixture = async (
  sockets: DeepReadonly<ReadonlySet<DeepReadonly<net.Socket>>>,
  server: DeepReadonly<net.Server>,
): Promise<void> => {
  for (const socket of sockets) {
    socket.destroy();
  }
  await new Promise<void>((resolve): void => {
    server.close((): void => {
      resolve();
    });
  });
};

/**
 * Starts a LAN-only HTTP fixture; no route leaves the local network.
 *
 * @param address - Private interface address to bind.
 * @returns The bound fixture.
 */
const startLocalFixture = async (address: string): Promise<LocalFixture> => {
  const sockets: Set<DeepReadonly<net.Socket>> = new Set<DeepReadonly<net.Socket>>();
  let count = magic0;
  const make = (): net.Server => fixtureListener(sockets, (): void => {
    count += magic1;
  });
  const bound: { port: number; server: net.Server } | undefined = await tryPorts(
    address,
    [...HTTP_PORTS, magic0],
    magic0,
    make,
  );
  if (bound === NO_VALUE) {
    throw new Error(`no local TCP fixture port available on ${address}`);
  }
  const close = async (): Promise<void> => await closeFixture(sockets, bound.server);
  return {
    address,
    close,
    connections: (): number => count,
    port: bound.port,
  };
};

/**
 * Runs a callback against the LAN-only fixture.
 *
 * @param run - Callback receiving the fixture.
 */
export const withLocalFixture = async (run: (fixture: DeepReadonly<LocalFixture>) => Promise<void>): Promise<void> => {
  const address: string | undefined = PRIVATE_IPV4;
  if (address === NO_VALUE) {
    throw new Error('no private interface for the relay fixture');
  }
  const local: LocalFixture = await startLocalFixture(address);
  try {
    await run(local);
  } finally {
    await local.close();
  }
};
