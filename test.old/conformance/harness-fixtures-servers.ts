import * as fs from 'node:fs/promises';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { NUMBER_200, NUMBER_404 } from '../numbers.js';
import { NUMBER_302, ZERO } from '../../src/core/numbers.js';
import { rootCertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { createServer as createHttpsServer } from 'node:https';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { RuntimeTokens } from './harness-fixtures-tokens.js';
import { withProperty } from '../values.js';

/** Closeable fixture server. */
export type FixtureServer = Readonly<{ close: (callback: () => void) => void }>;

/** Fixture servers and their resolved runtime tokens. */
export type StartedFixtures = Readonly<{ servers: readonly FixtureServer[]; tokens: RuntimeTokens }>;

type Started = Readonly<{ base: string; server: FixtureServer }>;
type Route = readonly [
status: number,
headers: Readonly<Record<string, string>>,
body?: string,
];
type Request = DeepReadonly<IncomingMessage>;
type Response = DeepReadonly<ServerResponse>;

const TEXT_HEADERS: Readonly<Record<string, string>> = { ...withProperty('content-type', 'text/plain') };
const ROUTES: ReadonlyMap<string, Route> = new Map([
  ['/redirect', [NUMBER_302, { location: '/text' }]],
  ['/text', [
    NUMBER_200,
    TEXT_HEADERS,
    'hello\n',
  ]],
]);
const DEFAULT_ROUTE: Route = [
  NUMBER_404,
  TEXT_HEADERS,
  'nope\n',
];

/** Handles the fixed HTTP fixture routes. */
const fixtureHandler = (request: Request, response: Response): void => {
  const [
    status,
    headers,
    body,
  ] = ROUTES.get(request.url ?? '') ?? DEFAULT_ROUTE;
  response.writeHead(status, headers);
  response.end(body);
};

const invalidAddress = (): never => {
  throw new Error('fixture server has no numeric address');
};

type Addressable = DeepReadonly<{ address: () => AddressInfo | string | null }>;

/** Reads a bound loopback server port. */
const portOf = (server: Addressable): number => {
  const address: AddressInfo | string | null = server.address();
  return address === null || typeof address === 'string' ? invalidAddress() : address.port;
};

const baseOf = (scheme: 'http' | 'https', server: Addressable): string => {
  const port: string = String(portOf(server));
  return `${scheme}://127.0.0.1:${port}`;
};

type ListenableServer = FixtureServer
  & DeepReadonly<{
    address: () => AddressInfo | string | null;
    listen: (
      port: number,
      host: string,
      callback: () => void,
    ) => unknown;
  }>;

const startedFixture = async (scheme: 'http' | 'https', server: ListenableServer): Promise<Started> => {
  const listening: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  server.listen(
    ZERO,
    '127.0.0.1',
    (): void => {
      listening.resolve(true);
    },
  );
  await listening.promise;
  return { base: baseOf(scheme, server), server };
};

const startHttpFixture = async (): Promise<Started> => await startedFixture('http', createServer(fixtureHandler));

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
  const http: Started = await startHttpFixture();
  servers.push(http.server);
  tokens.base = http.base;
  const secure: Started = await startHttpsFixture();
  servers.push(secure.server);
  tokens.tlsBase = secure.base;
  return { servers, tokens };
};
