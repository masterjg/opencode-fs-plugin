import * as net from 'node:net';
import {
  NUMBER_3000,
  NUMBER_5000,
  NUMBER_8000,
  NUMBER_8080,
  NUMBER_8888,
} from '../numbers.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { boundAddress } from './command-address-helper.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { PRIVATE_IPV4 } from './command-support-cli-net-ip.js';

/** Ports the relay sniffs as HTTP; the fixture falls back to an ephemeral one. */
const HTTP_PORTS: readonly number[] = [
  [NUMBER_8080, NUMBER_8000],
  [NUMBER_8888, NUMBER_3000],
  [NUMBER_5000],
].flat();

/** Bound local HTTP fixture used by the relay tests. */
export interface LocalFixture {
  readonly address: string;
  readonly close: () => Promise<void>;
  readonly connections: () => number;
  readonly port: number;
}

/** Starts listening on an address and port. */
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

/** Tries each candidate port in order. */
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
    return { port: boundAddress(candidate, 'local fixture has no TCP address').port, server: candidate };
  }
  candidate.close();
  return await tryPorts(
    address,
    ports,
    index + ONE,
    make,
  );
};

/** Builds a local HTTP listener that tracks accepted sockets. */
const fixtureListener = (sockets: DeepReadonly<Set<DeepReadonly<net.Socket>>>, onConnect: () => void): net.Server => {
  const listener: net.Server = net.createServer((socket: DeepReadonly<net.Socket>): void => {
    onConnect();
    sockets.add(socket);
    const dropSocket = (): void => {
      sockets.delete(socket);
    };
    socket.on('close', dropSocket);
    socket.on('error', dropSocket);
    socket.once('data', (): void => {
      socket.end('HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    });
    socket.resume();
  });
  listener.on('error', (): void => {
    sockets.clear();
  });
  const created: net.Server = listener;
  return created;
};

/** Closes a local fixture server and destroys its sockets. */
const closeFixture = async function closeFixture(
  sockets: DeepReadonly<ReadonlySet<DeepReadonly<net.Socket>>>,
  server: DeepReadonly<net.Server>,
): Promise<void> {
  sockets.forEach((socket: DeepReadonly<net.Socket>): void => {
    socket.destroy();
  });
  await new Promise<void>((resolve): void => {
    server.close((): void => {
      resolve();
    });
  });
};

/** Starts a LAN-only HTTP fixture; no route leaves the local network. */
const startLocalFixture = async (address: string): Promise<LocalFixture> => {
  const sockets: Set<DeepReadonly<net.Socket>> = new Set<DeepReadonly<net.Socket>>();
  let count = ZERO;
  const make = (): net.Server => fixtureListener(sockets, (): void => {
    count += ONE;
  });
  const bound: { port: number; server: net.Server } | undefined = await tryPorts(
    address,
    [...HTTP_PORTS, ZERO],
    ZERO,
    make,
  );
  if (bound === NO_VALUE) {
    throw new Error(`no local TCP fixture port available on ${address}`);
  }
  const close = async (): Promise<void> => await closeFixture(sockets, bound.server);
  const connections = (): number => count;
  return {
    address,
    close,
    connections,
    port: bound.port,
  };
};

/** Runs a callback against the LAN-only fixture. */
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
