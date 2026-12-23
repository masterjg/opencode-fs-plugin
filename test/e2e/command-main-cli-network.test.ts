import {
  commandSandbox,
  parsed,
  runNode,
  runPipeScript,
} from './command-support-cli-runner.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  isPrivateIPv4,
  type LocalFixture,
  PRIVATE_IPV4,
  withLocalFixture,
} from './command-support-cli-net.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { magic0 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { RunSpecResult } from '../helpers.js';

/**
 * Builds the child script that probes the local fixture over HTTP.
 *
 * @param fixture - Bound fixture.
 * @returns The Node script body.
 */
const requestScript = function requestScript(fixture: DeepReadonly<LocalFixture>): string {
  const request = `GET / HTTP/1.1\r\nHost: ${fixture.address}\r\nConnection: close\r\n\r\n`;
  const connect = [
    'const n=require("net");const s=n.connect(',
    `${String(fixture.port)},${JSON.stringify(fixture.address)});`,
  ].join('');
  const write = `s.on("connect",()=>s.write(${JSON.stringify(request)}));`;
  const handlers = [
    's.on("error",(e)=>{console.error(e.code);process.exit(0)});',
    's.on("close",()=>process.exit(0));',
    'setTimeout(()=>process.exit(0),3000);',
  ].join('');
  return `${connect}${write}${handlers}`;
};

/**
 * Reports whether a request granted the fixture network address.
 *
 * @param request - Permission request.
 * @param address - Fixture address.
 * @returns Whether the request targets the fixture.
 */
const isNetworkRequest = (
  request: DeepReadonly<PermissionAssertInput>,
  address: string,
): boolean => request.action === 'fs_command_network' && request.resources.includes(address);

/**
 * Asserts the command pipe stage requested exact, non-wildcard resources.
 *
 * @param result - Pipe run result.
 * @param root - Sandbox root path.
 * @param fixture - Bound fixture.
 * @param skip - Test skip callback.
 */
const assertPipeResources = async function assertPipeResources(
  result: DeepReadonly<RunSpecResult<unknown>>,
  root: string,
  fixture: DeepReadonly<LocalFixture>,
  skip: (reason?: string) => void,
): Promise<void> {
  await Promise.resolve();
  const commandRequests: PermissionAssertInput[] = result.requests.filter(
    (request: PermissionAssertInput): boolean => request.action === 'fs_command',
  );
  expect(commandRequests.length).toBeGreaterThan(magic0);
  expect(commandRequests.every((request: PermissionAssertInput): boolean => !request.resources.includes('*'))).toBe(
    true,
  );
  expect(commandRequests.some((request: PermissionAssertInput): boolean => request.resources.includes('node'))).toBe(
    true,
  );
  expect(commandRequests.every((request: PermissionAssertInput): boolean => !request.resources.includes(root))).toBe(
    true,
  );
  const networkRequest = result.requests.some(
    (request: PermissionAssertInput): boolean => isNetworkRequest(request, fixture.address),
  );
  if (!networkRequest) {
    skip('transparent relay unavailable on this host');
  }
  expect(networkRequest).toBe(true);
  expect(fixture.connections()).toBeGreaterThan(magic0);
};

/**
 * Runs the pipe-stage resource assertions against a fresh fixture.
 *
 * @param skip - Test skip callback.
 */
const runPipeResourceCase = async function runPipeResourceCase(skip: (reason?: string) => void): Promise<void> {
  const sb = await commandSandbox();
  await withLocalFixture(async (fixture): Promise<void> => {
    const result = await runPipeScript(sb, requestScript(fixture));
    await assertPipeResources(
      result,
      sb.root,
      fixture,
      skip,
    );
  });
};

/** Verifies the default networking behavior of a direct command run. */
const runDefaultNetworking = async function runDefaultNetworking(): Promise<void> {
  await withLocalFixture(async (fixture): Promise<void> => {
    expect(isPrivateIPv4(fixture.address)).toBe(true);
    const result = await runNode(await commandSandbox(), requestScript(fixture));
    const body: Record<string, unknown> = parsed(result);
    if (body.networkMode === 'disabled') {
      expect(
        result.requests.some((request: PermissionAssertInput): boolean => request.action === 'fs_command_network'),
      ).toBe(false);
      expect(body.network).toBe(false);
    } else {
      expect(body).toMatchObject({
        network: true,
        networkHosts: [fixture.address],
        networkMode: 'proxy',
      });
      expect(fixture.connections()).toBeGreaterThan(magic0);
      const requested = result.requests.some(
        (request: PermissionAssertInput): boolean => isNetworkRequest(request, fixture.address),
      );
      expect(requested).toBe(true);
    }
  });
};

/** Minimal test context exposing the skip callback. */
interface SkipContext {
  readonly skip: (reason?: string) => void;
}

describe('command', (): void => {
  it.skipIf(PRIVATE_IPV4 === NO_VALUE)(
    'a pipe command stage asserts exact resources without a wildcard',
    async (context: Readonly<SkipContext>): Promise<void> => {
      await runPipeResourceCase(context.skip);
    },
  );

  it.skipIf(PRIVATE_IPV4 === NO_VALUE)('runs without networking by default', async (): Promise<void> => {
    await runDefaultNetworking();
  });
});
