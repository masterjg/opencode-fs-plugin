import * as net from 'node:net';
import * as os from 'node:os';
import {
  magic0,
  magic1,
  magic10,
  magic16,
  magic168,
  magic172,
  magic192,
  magic3000,
  magic31,
  magic4,
  magic5000,
  magic8000,
  magic8080,
  magic8888,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { numberOf } from '../values.js';

/** Ports the relay sniffs as HTTP; the fixture falls back to an ephemeral one. */
const HTTP_PORTS: readonly number[] = [
  magic8080,
  magic8000,
  magic8888,
  magic3000,
  magic5000,
];

/**
 * Reports whether two leading octets form an RFC 1918 address.
 *
 * @param first - First octet.
 * @param second - Second octet.
 * @returns Whether the pair is private.
 */
const isPrivatePair = (first: number, second: number): boolean =>
  first === magic10
  || (first === magic192 && second === magic168)
  || (first === magic172 && second >= magic16 && second <= magic31);

/**
 * Reports whether an address is RFC 1918 only.
 *
 * @param address - Dotted IPv4 address.
 * @returns Whether the address is private.
 */
export const isPrivateIPv4 = (address: string): boolean => {
  const octets: number[] = address.split('.').map((part: string): number => Number(part));
  if (octets.length !== magic4 || octets.some((octet: number): boolean => !Number.isInteger(octet))) {
    return false;
  }
  return isPrivatePair(numberOf(octets[magic0], 'octet'), numberOf(octets[magic1], 'octet'));
};

/**
 * Finds the first non-internal RFC 1918 address.
 *
 * @returns The address, or undefined when the host has none.
 */
const privateIPv4 = (): string | undefined => {
  const infos: os.NetworkInterfaceInfo[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    if (list !== NO_VALUE) {
      infos.push(...list);
    }
  }
  for (const info of infos) {
    if (info.family === 'IPv4' && !info.internal && isPrivateIPv4(info.address)) {
      return info.address;
    }
  }
  return NO_VALUE;
};

/** First private IPv4 address of the host, when one exists. */
export const PRIVATE_IPV4: string | undefined = privateIPv4();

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
const listenServer = async (server: DeepReadonly<net.Server>, address: string, port: number): Promise<boolean> =>
  await new Promise<boolean>((resolve): void => {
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

/**
 * Starts a LAN-only HTTP fixture; no route leaves the local network.
 *
 * @param address - Private interface address to bind.
 * @returns The bound fixture.
 */
const startLocalFixture = async (address: string): Promise<LocalFixture> => {
  const sockets: Set<DeepReadonly<net.Socket>> = new Set<DeepReadonly<net.Socket>>();
  let count = magic0;
  const make = (): net.Server => {
    const listener: net.Server = net.createServer((socket: DeepReadonly<net.Socket>): void => {
      count += magic1;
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
  const bound: { port: number; server: net.Server } | undefined = await tryPorts(
    address,
    [...HTTP_PORTS, magic0],
    magic0,
    make,
  );
  if (bound === NO_VALUE) {
    throw new Error(`no local TCP fixture port available on ${address}`);
  }
  const fixtureServer: net.Server = bound.server;
  const close = async (): Promise<void> => {
    for (const socket of sockets) {
      socket.destroy();
    }
    await new Promise<void>((resolve): void => {
      fixtureServer.close((): void => {
        resolve();
      });
    });
  };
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
