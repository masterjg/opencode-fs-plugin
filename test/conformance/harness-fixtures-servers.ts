import * as fs from 'node:fs/promises';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import {
  magic0,
  magic200,
  magic302,
  magic404,
} from '../magic-numbers.js';
import {
  rootCertificates,
  setDefaultCACertificates,
} from 'node:tls';
import type { AddressInfo } from 'node:net';
import { createServer as createHttpsServer } from 'node:https';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { namedKey86 } from '../named-keys.js';
import type { RuntimeTokens } from './harness-fixtures-tokens.js';

/** Closeable fixture server. */
export type FixtureServer = Readonly<{ close: (callback: () => void) => void }>;

/** Fixture servers and their resolved runtime tokens. */
export type StartedFixtures = Readonly<{ servers: readonly FixtureServer[]; tokens: RuntimeTokens }>;

type Started = Readonly<{ base: string; server: FixtureServer }>;

/** Handles the fixed HTTP fixture routes. */
const fixtureHandler = function fixtureHandler(
  request: DeepReadonly<IncomingMessage>,
  response: DeepReadonly<ServerResponse>,
): void {
  if (request.url === '/text') {
    response.writeHead(magic200, { [namedKey86]: 'text/plain' });
    response.end('hello\n');
    return;
  }
  if (request.url === '/redirect') {
    response.writeHead(magic302, { location: '/text' });
    response.end();
    return;
  }
  response.writeHead(magic404, { [namedKey86]: 'text/plain' });
  response.end('nope\n');
};

/** Waits until a server listens on a random loopback port. */
const listenOnRandomPort = async function listenOnRandomPort(server: ListenableServer): Promise<void> {
  await new Promise<void>((resolve): void => {
    server.listen(
      magic0,
      '127.0.0.1',
      (): void => resolve(),
    );
  });
};

const invalidAddress = (): never => {
  throw new Error('fixture server has no numeric address');
};

/** Reads a bound loopback server port. */
const portOf = (server: DeepReadonly<{ address: () => AddressInfo | string | null }>): number => {
  const address: AddressInfo | string | null = server.address();
  return address === null || typeof address === 'string' ? invalidAddress() : address.port;
};

const baseOf = (
  scheme: 'http' | 'https',
  server: DeepReadonly<{ address: () => AddressInfo | string | null }>,
): string => `${scheme}://127.0.0.1:${String(portOf(server))}`;

type ListenableServer = FixtureServer
  & DeepReadonly<{
    address: () => AddressInfo | string | null;
    listen: (
      port: number,
      host: string,
      callback: () => void,
    ) => unknown;
  }>;

const startedFixture = async (
  scheme: 'http' | 'https',
  server: ListenableServer,
): Promise<Started> => {
  await listenOnRandomPort(server);
  return { base: baseOf(scheme, server), server };
};

/** Starts an HTTP server on a random loopback port. */
const startHttpFixture = async (): Promise<Started> => await startedFixture('http', createServer(fixtureHandler));

/** Starts the committed-certificate HTTPS fixture server. */
const startHttpsFixture = async (): Promise<Started> => {
  const key: Buffer = await fs.readFile(new URL('./fixtures/key.pem', import.meta.url));
  const cert: Buffer = await fs.readFile(new URL('./fixtures/cert.pem', import.meta.url));
  setDefaultCACertificates([...rootCertificates, cert.toString('utf8')]);
  return await startedFixture('https', createHttpsServer({ cert, key }, fixtureHandler));
};

/** Starts both fixture servers when the manifest enables them. */
export const startFixtures = async function startFixtures(
  request: DeepReadonly<{ enabled: boolean; tokens: DeepReadonly<RuntimeTokens> }>,
): Promise<StartedFixtures> {
  const tokens: RuntimeTokens = { ...request.tokens };
  const servers: FixtureServer[] = [];
  if (!request.enabled) {
    return { servers, tokens };
  }
  const http = await startHttpFixture();
  servers.push(http.server);
  tokens.base = http.base;
  const secure = await startHttpsFixture();
  servers.push(secure.server);
  tokens.tlsBase = secure.base;
  return { servers, tokens };
};
