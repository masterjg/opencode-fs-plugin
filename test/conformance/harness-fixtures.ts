import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { magic0, magic200, magic302, magic404 } from "../magic-numbers.js";
import { namedKey173, namedKey174, namedKey175, namedKey176, namedKey177, namedKey178, namedKey179, namedKey180, namedKey181, namedKey182, namedKey86 } from "../named-keys.js";
import { rootCertificates, setDefaultCACertificates } from "node:tls";
import type { AddressInfo } from "node:net";
import { createServer as createHttpsServer } from "node:https";
import type { DeepReadonly } from "../../src/core/readonly.js";
import type { FixtureOp } from "./types.js";
import { isRecord } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";

/** Runtime token values shared by one session. */
export interface RuntimeTokens { base: string; job: string; tlsBase: string; }

/** Closeable fixture server. */
export type FixtureServer = Readonly<{ close: (callback: ((() => void))) => void }>;

/** Fixture servers and their resolved runtime tokens. */
export type StartedFixtures = Readonly<{ servers: readonly FixtureServer[]; tokens: RuntimeTokens }>;

/** Exact numeric runtime tokens. */
const NUMERIC_TOKENS: Readonly<Record<string, number>> = { [namedKey175]: process.getgid?.() ?? magic0, [namedKey177]: process.pid, [namedKey181]: process.getuid?.() ?? magic0 };

/**
 * Writes one file fixture from text or base64 data.
 *
 * @param fixture - Write or base64 write operation.
 * @param full - Absolute destination path.
 * @returns Resolves once written.
 */
const writeFixture = async function writeFixture({ fixture, full }: ((Readonly<{ fixture: Extract<FixtureOp, { op: "write" | "writeBase64" }>; full: string }>))): Promise<void> {
  const data: string | Buffer = fixture.op === "write" ? fixture.content : Buffer.from(fixture.data, "base64");
  await fs.writeFile(full, data);
  if (fixture.mode !== NO_VALUE) {await fs.chmod(full, fixture.mode);}
};

/**
 * Applies one declarative fixture operation.
 *
 * @param fixture - Operation to apply.
 * @param root - Sandbox root.
 * @returns Resolves once the fixture exists.
 */
export const applyFixture = async function applyFixture(fixture: ((Exclude<FixtureOp, { op: "tool" | "job" }>)), root: ((string))): Promise<void> {
  const full: string = path.join(root, fixture.path);
  if (fixture.op === "mkdir") {
    await fs.mkdir(full, { recursive: true });
    return;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  if (fixture.op === "chmod") {
    await fs.chmod(full, fixture.mode);
    return;
  }
  if (fixture.op === "utimes") {
    await fs.utimes(full, new Date(fixture.atime), new Date(fixture.mtime));
    return;
  }
  if (fixture.op === "symlink") {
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
export const resolveString = function resolveString(value: ((string)), root: ((string)), tokens: ((DeepReadonly<RuntimeTokens>))): string {
  const entries: Record<string, string> = { [namedKey173]: tokens.base, [namedKey174]: String(process.getgid?.() ?? magic0), [namedKey176]: tokens.job, [namedKey178]: root, [namedKey179]: tokens.tlsBase, [namedKey180]: String(process.getuid?.() ?? magic0), [namedKey182]: os.userInfo().username };
  return (Object.entries(entries).reduce((text: ((string)), [token, replacement]: ((readonly [string, string]))) : string => text.replaceAll(token, replacement), value));
};

/**
 * Recursively resolves runtime tokens in a manifest value.
 *
 * @param value - Raw manifest value.
 * @param root - Sandbox root.
 * @param tokens - Runtime token values.
 * @returns Value with runtime tokens resolved.
 */
export const resolveTokens = function resolveTokens(value: ((unknown)), root: ((string)), tokens: ((DeepReadonly<RuntimeTokens>))): unknown {
  if (typeof value === "string") {return (NUMERIC_TOKENS[value] ?? resolveString(value, root, tokens));}
  if (Array.isArray(value)) {return (value.map((entry: ((unknown))) : unknown => resolveTokens(entry, root, tokens)));}
  if (isRecord(value)) {return (Object.fromEntries(Object.entries(value).map(([key, entry]: ((readonly [string, unknown]))) : [string, unknown] => [key, resolveTokens(entry, root, tokens)])));}
  return (value);
};

/**
 * Serves the fixed HTTP fixture routes.
 *
 * @param request - Incoming request.
 * @param response - Response to complete.
 */
const fixtureHandler = function fixtureHandler(request: ((DeepReadonly<IncomingMessage>)), response: ((DeepReadonly<ServerResponse>))): void {
  if (request.url === "/text") { response.writeHead(magic200, { [namedKey86]: "text/plain" }); response.end("hello\n"); return; }
  if (request.url === "/redirect") { response.writeHead(magic302, { location: "/text" }); response.end(); return; }
  response.writeHead(magic404, { [namedKey86]: "text/plain" }); response.end("nope\n");
};

/**
 * Waits for a server listening on a random loopback port.
 *
 * @param server - Server to start.
 * @returns Resolves once listening.
 */
const listenOnRandomPort = async function listenOnRandomPort(server: ((DeepReadonly<{ listen: (port: ((number)), host: ((string)), callback: ((() => void))) => unknown }>))): Promise<void> {
  await new Promise<void>((resolve) : void => { server.listen(magic0, "127.0.0.1", () : void => resolve()); });
};

/**
 * Reads the bound numeric port from a server.
 *
 * @param server - Listening server.
 * @returns Bound port.
 */
const portOf = function portOf(server: ((DeepReadonly<{ address: () => AddressInfo | string | null }>))): number {
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string") {throw new Error("fixture server has no numeric address");}
  return (address.port);
};

/**
 * Starts the plain HTTP fixture server.
 *
 * @returns The server and its base URL.
 */
const startHttpFixture = async function startHttpFixture(): Promise<Readonly<{ base: string; server: FixtureServer }>> {
  const server = createServer(fixtureHandler);
  await listenOnRandomPort(server);
  return ({ base: `http://127.0.0.1:${String(portOf(server))}`, server });
};

/**
 * Starts the HTTPS fixture server with the committed test certificate.
 *
 * @returns The server and its base URL.
 */
const startHttpsFixture = async function startHttpsFixture(): Promise<Readonly<{ base: string; server: FixtureServer }>> {
  const key: Buffer = await fs.readFile(new URL("./fixtures/key.pem", import.meta.url));
  const cert: Buffer = await fs.readFile(new URL("./fixtures/cert.pem", import.meta.url));
  setDefaultCACertificates([...rootCertificates, cert.toString("utf8")]);
  const server = createHttpsServer({ cert, key }, fixtureHandler);
  await listenOnRandomPort(server);
  return ({ base: `https://127.0.0.1:${String(portOf(server))}`, server });
};

/**
 * Starts fixture servers when the manifest asks for them.
 *
 * @param request - Server switch and base tokens.
 * @returns Servers and tokens with their URLs assigned.
 */
export const startFixtures = async function startFixtures(request: ((DeepReadonly<{ enabled: boolean; tokens: DeepReadonly<RuntimeTokens> }>))): Promise<StartedFixtures> {
  const tokens: RuntimeTokens = { ...request.tokens };
  const servers: FixtureServer[] = [];
  if (!request.enabled) {return ({ servers, tokens });}
  const http = await startHttpFixture();
  servers.push(http.server);
  tokens.base = http.base;
  const secure = await startHttpsFixture();
  servers.push(secure.server);
  tokens.tlsBase = secure.base;
  return ({ servers, tokens });
};
