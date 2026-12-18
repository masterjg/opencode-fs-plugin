import { createServer, type IncomingHttpHeaders, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { magic0, magic1, magic200 } from "../magic-numbers.js";
import type { AddressInfo } from "node:net";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { sandbox as labSandbox } from "./command-security-support-env.js";
import { namedKey86 } from "../named-keys.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { once } from "node:events";
import { runtimeCleanups } from "../setup-runtime.js";
import type { Sandbox } from "../../src/core/sandbox.js";

/** Request details captured by a response fixture. */
interface ProbeValue {
  readonly body?: string;
  readonly headers?: DeepReadonly<IncomingHttpHeaders>;
  readonly method?: string;
}

/** A live request probe whose state is read through a function. */
export interface Probe {
  readonly record: (request: DeepReadonly<IncomingMessage>) => void;
  readonly value: () => ProbeValue;
}

/** Loopback HTTP fixture server and its request count. */
interface Fixture {
  hits: number;
  url: string;
}

/** Cross-origin redirect lab: a source that bounces into a target. */
interface CrossLab {
  readonly sb: Sandbox;
  readonly source: Fixture;
  readonly target: Fixture;
}

/** Same-origin redirect lab: one server bouncing `/start` to `/capture`. */
interface SameLab {
  readonly fixture: Fixture;
  readonly sb: Sandbox;
}

/** A loopback request handler. */
type FixtureHandler = (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>) => void;

/**
 * Creates an empty request probe.
 *
 * @returns The probe.
 */
export const makeProbe = function makeProbe(): Probe {
  let state: { body?: string; headers?: DeepReadonly<IncomingHttpHeaders>; method?: string } = {};
  const record = (request: DeepReadonly<IncomingMessage>): void => {
    let body: string = "";
    if (request.method !== NO_VALUE) {state = { ...state, method: request.method };}
    state = { ...state, body, headers: request.headers };
    request.on("data", (chunk: DeepReadonly<Buffer>): void => {
      body += chunk.toString("utf8");
      state = { ...state, body };
    });
  };
  return { record, value: (): ProbeValue => ({ ...state }) };
};

/**
 * Writes a plain-text 200 response.
 *
 * @param response - Response to complete.
 * @param body - Response body.
 */
const reply = function reply(response: DeepReadonly<ServerResponse>, body: string): void {
  response.writeHead(magic200, { [namedKey86]: "text/plain" });
  response.end(body);
};

/**
 * Starts a fixture server on a loopback port.
 *
 * @param handler - Request handler.
 * @returns The fixture URL and hit count.
 */
const serve = async function serve(handler: FixtureHandler): Promise<Fixture> {
  const fixture: Fixture = { hits: magic0, url: "" };
  const server: Server = createServer(
    (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
      fixture.hits += magic1;
      handler(request, response);
    },
  );
  server.listen(magic0, "127.0.0.1");
  await once(server, "listening");
  runtimeCleanups().push(async (): Promise<void> => {
    server.close();
    await once(server, "close");
  });
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string") {throw new Error("no HTTP fixture address");}
  fixture.url = `http://127.0.0.1:${address.port}`;
  return fixture;
};

/**
 * Builds a handler that replies with a body, optionally probing the request.
 *
 * @param body - Response body.
 * @param probe - Optional request record.
 * @returns The request handler.
 */
const bodyHandler = function bodyHandler(body: string, probe?: Probe): FixtureHandler {
  return (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
    if (probe === NO_VALUE) {
      reply(response, body);
      return;
    }
    probe.record(request);
    request.on("end", (): void => reply(response, body));
  };
};

/**
 * Starts a 200 text/plain server, optionally probing the request.
 *
 * @param body - Response body.
 * @param probe - Optional request record.
 * @returns The fixture.
 */
export const textServer = async function textServer(body: string, probe?: Probe): Promise<Fixture> {
  return await serve(bodyHandler(body, probe));
};

/**
 * Starts a server that answers every request with one redirect status.
 *
 * @param status - Redirect status.
 * @param location - Redirect target.
 * @returns The fixture.
 */
const bounce = async function bounce(status: number, location: string): Promise<Fixture> {
  return await serve((request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
    request.resume();
    response.writeHead(status, { location });
    response.end();
  });
};

/**
 * Starts a target plus a source that redirects into it.
 *
 * @param status - Redirect status.
 * @param options - Target body and optional probe.
 * @returns The sandbox and both fixtures.
 */
export const crossLab = async function crossLab(
  status: number,
  options: DeepReadonly<{ readonly body?: string; readonly probe?: Probe }> = {},
): Promise<CrossLab> {
  const target: Fixture = await textServer(options.body ?? "should not run", options.probe);
  const source: Fixture = await bounce(status, `${target.url}/capture`);
  return { sb: await labSandbox(), source, target };
};

/**
 * Starts one server whose `/start` path redirects to `location`.
 *
 * @param status - Redirect status.
 * @param probe - Optional request record.
 * @param location - Redirect target path.
 * @returns The fixture.
 */
export const sameFixture = async function sameFixture(status: number, probe?: Probe, location: string = "/capture"): Promise<Fixture> {
  const collect: FixtureHandler = bodyHandler("ok", probe);
  return await serve((request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
    if (request.url === "/start") {
      response.writeHead(status, { location });
      response.end();
      return;
    }
    collect(request, response);
  });
};

/**
 * Builds a same-origin redirect lab.
 *
 * @param status - Redirect status.
 * @param probe - Optional request record.
 * @returns The sandbox and fixture.
 */
export const sameLab = async function sameLab(status: number, probe?: Probe): Promise<SameLab> {
  return { fixture: await sameFixture(status, probe), sb: await labSandbox() };
};
