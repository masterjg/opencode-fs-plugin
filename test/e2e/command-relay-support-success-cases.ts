import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  copyTrueBinary,
  deniedCase,
  type Fixture,
  grantsByAction,
  type Outcome,
  type RelayCase,
  relayCaseOf,
  rulesFor,
} from './command-relay-support-success-fixtures.js';
import {
  magic0,
  magic1,
  magic60000,
} from '../magic-numbers.js';
import {
  namedKey118,
  namedKey127,
  namedKey128,
  namedKey43,
  namedKey54,
  namedKey62,
} from '../named-keys.js';
import { type PolicyRule, relayState } from './command-relay-support-success-state.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeCommandPath } from './command-support-cli-fixture.js';
import { runtimeEnv } from '../setup-runtime.js';

/** Proxy variables that procage owns in the child environment. */
const PROXY_ENV: Record<string, string> = Object.fromEntries([
  [namedKey118, 'http://proxy.example:8443'],
  [namedKey127, 'http://proxy.example:8443'],
  [namedKey128, 'http://proxy.example:8443'],
  [namedKey54, 'http://proxy.example:8443'],
  [namedKey43, 'must-not-reach-the-child'],
]);

/** The allowed flow verdict. */
const ALLOWED = true;

/**
 * Builds a configured-path fixture for one real directory.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The fixture.
 */
const singlePathFixture = async function singlePathFixture(prefix: string): Promise<Fixture> {
  const real: string = await makeCommandPath(prefix);
  return { options: { commandPaths: [real] }, paths: [real] };
};

/** Builds a symlinked command-path fixture. */
const symlinkFixture = async function symlinkFixture(): Promise<Fixture> {
  const realDir: string = await makeCommandPath('fs-command-link-path-');
  const realTargetDir: string = await makeCommandPath('fs-command-link-target-');
  await fs.symlink(path.relative(realDir, await copyTrueBinary(realTargetDir)), path.join(realDir, 'fs-command-link'));
  return { options: { commandPaths: [realDir] }, paths: [realDir, realTargetDir] };
};

/** The proxy success table. */
const PROXY_CASE: RelayCase = relayCaseOf('does not forward caller proxy variables when procage owns the proxy', {
  env: PROXY_ENV,
  options: { grantNode: false },
  verify: async (): Promise<void> => {
    await Promise.resolve();
    const spawnEnv: DeepReadonly<Record<string, string>> | undefined = relayState().spawnEnv;
    expect(spawnEnv).toBeDefined();
    expect(Object.keys(spawnEnv ?? {})).not.toEqual(
      expect.arrayContaining([
        namedKey43,
        namedKey54,
        namedKey118,
        namedKey127,
        namedKey128,
      ]),
    );
    expect(spawnEnv?.[namedKey62]).toEqual(expect.any(String));
  },
});

export const CASES: readonly RelayCase[] = [
  relayCaseOf('enables the proxy decider and authorizes the named flow', {
    verify: async (outcome: DeepReadonly<Outcome>): Promise<void> => {
      await Promise.resolve();
      expect(relayState().proxyHosts).toEqual([]);
      expect(relayState().options?.decide).toEqual(expect.any(Function));
      expect(relayState().options).toMatchObject({ decideLocal: true, decideTimeoutMs: magic60000 });
      expect(relayState().decision).toBe(ALLOWED);
      expect(outcome.body).toMatchObject({
        exitCode: magic0,
        network: true,
        networkHosts: ['registry.npmjs.org'],
        networkMode: 'proxy',
        stdout: 'allowed',
      });
      expect(outcome.body).not.toHaveProperty('networkReason');
      expect(grantsByAction(outcome.result).get('fs_command_network') ?? []).toContain('registry.npmjs.org');
      expect(relayState().closed).toBe(magic1);
    },
  }),
  PROXY_CASE,
  relayCaseOf('grants read and exec only for configured command paths', {
    fixture: async (): Promise<Fixture> => await singlePathFixture('fs-command-proxy-paths-'),
    verify: async (outcome: DeepReadonly<Outcome>, fixture: DeepReadonly<Fixture>): Promise<void> => {
      await Promise.resolve();
      const real: string = fixture.paths[magic0] ?? '';
      expect(new Set(rulesFor(real).map((rule: PolicyRule): string => rule.access))).toEqual(new Set(['read', 'exec']));
      expect(outcome.body).toMatchObject({ exitCode: magic0 });
      const childPath: string = [...outcome.result.commandPaths, runtimeEnv().PATH ?? '']
        .filter((entry: string): boolean => entry.length > magic0)
        .join(path.delimiter);
      expect(relayState().spawnEnv?.PATH).toBe(childPath);
    },
  }),
  relayCaseOf('executes a symlink target without granting its directory read or write', {
    fixture: symlinkFixture,
    input: { command: 'fs-command-link' },
    verify: async (outcome: DeepReadonly<Outcome>, fixture: DeepReadonly<Fixture>): Promise<void> => {
      await Promise.resolve();
      const [realDir = '', realTargetDir = ''] = fixture.paths;
      expect(new Set(rulesFor(realDir).map((rule: PolicyRule): string => rule.access))).toEqual(
        new Set(['read', 'exec']),
      );
      expect(new Set(rulesFor(realTargetDir).map((rule: PolicyRule): string => rule.access))).toEqual(
        new Set(['exec']),
      );
      expect(outcome.body).toMatchObject({ exitCode: magic0 });
    },
  }),
  relayCaseOf('does not consult a legacy fs_exec_network rule', {
    options: { denyLegacyNetwork: true },
    verify: async (outcome: DeepReadonly<Outcome>): Promise<void> => {
      await Promise.resolve();
      expect(relayState().decision).toBe(ALLOWED);
      expect(outcome.body).toMatchObject({
        exitCode: magic0,
        network: true,
        networkHosts: ['registry.npmjs.org'],
        networkMode: 'proxy',
        stdout: 'allowed',
      });
      expect(grantsByAction(outcome.result).has('fs_exec_network')).toBe(false);
      expect(grantsByAction(outcome.result).get('fs_command_network') ?? []).toContain('registry.npmjs.org');
    },
  }),
  deniedCase(
    'denies the flow when fs_command_network rejects the resource',
    async (outcome: DeepReadonly<Outcome>): Promise<void> => {
      await Promise.resolve();
      expect(relayState().decision).toBe(false);
      expect(outcome.body).toMatchObject({
        exitCode: magic1,
        networkHosts: [],
        stdout: 'denied',
      });
      expect(grantsByAction(outcome.result).get('fs_command_network') ?? []).toContain('registry.npmjs.org');
    },
  ),
];
