import * as fs from "node:fs/promises";
import { aroundEach, describe, expect, it, vi } from "vitest";
import { type FakeSocket, rejectionOf, relayState, startRuntime } from "./relay-control-start-error-support.js";
import { getRuntime, type Runtime, withRuntime } from "../../src/core/runtime.js";
import { magic0, magic0o600, magic1, magic1n, magic60000 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { makeRoot } from "../helpers.js";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { runtimeRoots } from "../setup-runtime.js";

vi.mock("node:net", async (): Promise<Record<string, unknown>> => {
  const { createNetMock: loadNetMock } = await import("./relay-control-start-error-support.js");
  return loadNetMock();
});

aroundEach(async (runTest: () => Promise<void>): Promise<void> => {
  await withRuntime(startRuntime(), runTest);
});

/**
 * Creates a temporary root that the runtime removes after the test.
 *
 * @returns The temporary directory.
 */
const freshRoot = (async function freshRoot(): Promise<string> {
  const baseDir: string = await makeRoot("relay-start-error-");
  runtimeRoots().push(baseDir);
  return baseDir;
});

/**
 * Network assertion that allows every resource.
 *
 * @returns Nothing.
 */
const noopAssertNetwork = (async function noopAssertNetwork(): Promise<void> {
  await Promise.resolve();
});

/**
 * Wraps fs so the socket chmod can fail on demand.
 *
 * @param base - Active runtime.
 * @returns The fault-aware filesystem module.
 */
const chmodFailingFs = (function chmodFailingFs(base: DeepReadonly<Runtime>): typeof fs {
  return new Proxy(base.fs, {
    get(target: DeepReadonly<typeof fs>, property: string | symbol): unknown {
      if (property === "chmod") {
        return async (targetPath: DeepReadonly<fs.FileHandle | string>, mode: number): Promise<void> => {
          if (mode === magic0o600 && relayState().failSocketChmod) {throw new Error("chmod denied");}
          if (typeof targetPath !== "string") {throw new TypeError("unsupported chmod target");}
          await target.chmod(targetPath, mode);
        };
      }
      return Reflect.get(target, property);
    },
  });
});

const listenErrorCase = (async function listenErrorCase(): Promise<void> {
  relayState().listenError = new Error("listen failed");
  const baseDir: string = await freshRoot();
  const server: RelayControlServer = new RelayControlServer({ assertNetwork: noopAssertNetwork, baseDir, runId: magic1n });
  const error: Error = await rejectionOf(server.start());
  expect(error).toMatchObject({ code: "io" });
  expect(error.message).toMatch(/relay control server failed to start: listen failed/u);
  expect(await fs.readdir(baseDir)).toEqual([]);
  expect(server.socketPath).toBe("");
  expect(relayState().closed).toBe(magic1);
  await server.close();
});

const chmodErrorCase = (async function chmodErrorCase(): Promise<void> {
  relayState().acceptOnListen = true;
  relayState().failSocketChmod = true;
  const baseDir: string = await freshRoot();
  const server: RelayControlServer = new RelayControlServer({ assertNetwork: noopAssertNetwork, baseDir, requestTimeoutMs: magic60000, runId: magic1n });
  const base: Runtime = getRuntime();
  const faultFs: typeof fs = chmodFailingFs(base);
  const error: Error = await rejectionOf(withRuntime({ ...base, fs: faultFs }, async (): Promise<string> => await server.start()));
  expect(error).toMatchObject({ code: "io" });
  expect(error.message).toMatch(/relay control server failed to start: chmod denied/u);
  expect(relayState().sockets).toHaveLength(magic1);
  expect(relayState().sockets.map((socket: DeepReadonly<FakeSocket>): number => socket.destroyed)).toEqual([magic1]);
  expect(relayState().closed).toBe(magic1);
  expect(server.pendingCount).toBe(magic0);
  expect(server.decidedCount).toBe(magic0);
  expect(server.socketPath).toBe("");
  expect(await fs.readdir(baseDir)).toEqual([]);
});

describe("relay control start error", () : void => {
  it("rejects and removes its directory when listen emits an asynchronous error", listenErrorCase);
  it("ends an accepted session and cleans up when the socket chmod fails", chmodErrorCase);
});
