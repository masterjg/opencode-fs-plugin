import { afterAll, beforeAll, describe, it } from "vitest";
import { startCurlServer, stopCurlServer } from "./curl-support-server.js";
import { requestCases } from "./curl-support-cases-request.js";
import type { Server } from "node:http";
import { transferCases } from "./curl-support-cases-transfer.js";
import type { UrlBuilder } from "./curl-support-run.js";

let server: Server;
let base: string;

beforeAll(async () : Promise<void> => {
  ({ base, server } = await startCurlServer());
});

afterAll(async () : Promise<void> => {
  await stopCurlServer(server);
});

/**
 * Builds a fixture URL from a path suffix.
 *
 * @param suffix - Path suffix.
 * @returns The absolute URL.
 */
const url: UrlBuilder = (suffix: string): string => `${base}${suffix}`;

describe("curl", () : void => {
  const cases: readonly (readonly [string, () => Promise<void>])[] = [
    ...transferCases(url),
    ...requestCases(url),
  ];
  cases.forEach(([name, body]): void => {
    it(name, body);
  });
});
