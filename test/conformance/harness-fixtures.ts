import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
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
  namedKey173,
  namedKey174,
  namedKey175,
  namedKey176,
  namedKey177,
  namedKey178,
  namedKey179,
  namedKey180,
  namedKey181,
  namedKey182,
  namedKey86,
} from '../named-keys.js';
import { rootCertificates, setDefaultCACertificates } from 'node:tls';
import type { AddressInfo } from 'node:net';
import { createServer as createHttpsServer } from 'node:https';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { FixtureOp } from './types.js';
import { isRecord } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** Runtime token values shared by one session. */
export interface RuntimeTokens {
  base: string;
  job: string;
  tlsBase: string;
}

/** Closeable fixture server. */
export type FixtureServer = Readonly<{ close: (callback: () => void) => void }>;

/** Fixture servers and their resolved runtime tokens. */
export type StartedFixtures = Readonly<{ servers: readonly FixtureServer[]; tokens: RuntimeTokens }>;

/** Exact numeric runtime tokens. */
const NUMERIC_TOKENS: Readonly<Record<string, number>> = {
  [namedKey175]: process.getgid?.() ?? magic0,
  [namedKey177]: process.pid,
  [namedKey181]: process.getuid?.() ?? magic0,
};

/**
 * Writes one file fixture from text or base64 data.
 *
 * @param fixture - Write or base64 write operation.
 * @param full - Absolute destination path.
 * @returns Resolves once written.
 */
const writeFixture = async function writeFixture({
  fixture,
  full,
}: Readonly<{ fixture: Extract<FixtureOp, { op: 'write' | 'writeBase64' }>; full: string }>): Promise<void> {
  const data: string | Buffer = fixture.op === 'write' ? fixture.content : Buffer.from(fixture.data, 'base64');
  await fs.writeFile(full, data);
  if (fixture.mode !== NO_VALUE) {
    await fs.chmod(full, fixture.mode);
  }
};

/**
 * Applies one declarative fixture operation.
 *
 * @param fixture - Operation to apply.
 * @param root - Sandbox root.
 * @returns Resolves once the fixture exists.
 */
export const applyFixture = async function applyFixture(
  fixture: Exclude<FixtureOp, { op: 'tool' | 'job' }>,
  root: string,
): Promise<void> {
  const full: string = path.join(root, fixture.path);
  if (fixture.op === 'mkdir') {
    await fs.mkdir(full, { recursive: true });
    return;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  if (fixture.op === 'chmod') {
    await fs.chmod(full, fixture.mode);
    return;
  }
  if (fixture.op === 'utimes') {
    await fs.utimes(
      full,
      new Date(fixture.atime),
      new Date(fixture.mtime),
    );
    return;
  }
  if (fixture.op === 'symlink') {
    await fs.symlink(fixture.target, full);
    return;
  }
  await writeFixture({ fixture, full });
};

/**
 * Replaces runtime tokens in a string.
 *
 * @param value - Raw manifest string.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns String with runtime tokens resolved.
 */
export const resolveString = function resolveString(
  value: string,
  root: string,
  tokens: DeepReadonly<RuntimeTokens>,
): string {
  const entries: Record<string, string> = {
    [namedKey173]: tokens.base,
    [namedKey174]: String(process.getgid?.() ?? magic0),
    [namedKey176]: tokens.job,
    [namedKey178]: root,
    [namedKey179]: tokens.tlsBase,
    [namedKey180]: String(process.getuid?.() ?? magic0),
    [namedKey182]: os.userInfo().username,
  };
  return Object.entries(entries).reduce(
    (text: string, [token, replacement]: readonly [string, string]): string => text.replaceAll(token, replacement),
    value,
  );
};

/**
 * Recursively resolves runtime tokens in a manifest value.
 *
 * @param value - Raw manifest value.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns Value with runtime tokens resolved.
 */
export const resolveTokens = function resolveTokens(
  value: unknown,
  root: string,
  tokens: DeepReadonly<RuntimeTokens>,
): unknown {
  if (typeof value === 'string') {
    return NUMERIC_TOKENS[value] ?? resolveString(
      value,
      root,
      tokens,
    );
  }
  if (Array.isArray(value)) {
    return value.map((entry: unknown): unknown => resolveTokens(
      entry,
      root,
      tokens,
    ));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]: readonly [string, unknown]): [string, unknown] => [
        key,
        resolveTokens(
          entry,
          root,
          tokens,
        ),
      ]),
    );
  }
  return value;
};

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
): Promise<Readonly<{ base: string; server: FixtureServer }>> => {
  await listenOnRandomPort(server);
  return { base: baseOf(scheme, server), server };
};

/** Starts an HTTP server on a random loopback port. */
const startHttpFixture = async (): Promise<Readonly<{ base: string; server: FixtureServer }>> =>
  await startedFixture('http', createServer(fixtureHandler));

/** Starts the committed-certificate HTTPS fixture server. */
const startHttpsFixture = async (): Promise<Readonly<{ base: string; server: FixtureServer }>> => {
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
