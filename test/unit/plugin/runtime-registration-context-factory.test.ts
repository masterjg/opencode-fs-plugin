import { expect, it } from 'vitest';
import { PermissionGateFactory as HostPermissionGateFactory } from '@/core/permissions/host/permission-gate-factory.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import { RegistrationFactoryHarness } from '@support/plugin/registration-factory-harness.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

interface FixtureFields {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
}

const wiredContext = (harness: Ro<RegistrationFactoryHarness>): SetupContext => pluginSupport.setupContext({
  options: {
    commandEnvFiles: ['a.env'],
    commandEnvVars: { key: 'value' },
    commandPaths: ['/bin'],
    concurrency: TWO,
    jobDir: '/jobs',
  },
  permission: harness.permission(),
});

const assertWiring = (
  fixture: Ro<FixtureFields>,
  harness: Ro<RegistrationFactoryHarness>,
  registration: Ro<RegistrationContext>,
): void => {
  expect(registration.jobs).toBe(harness.jobManager);
  expect(registration.runtime).toBe(fixture.runtime);
  expect(registration.sandbox).toBe(fixture.sandbox);
  expect(registration.concurrency).toBe(TWO);
  expect(registration.tasks.limit).toBe(TWO);
  expect(registration.permissionGates).toBeInstanceOf(HostPermissionGateFactory);
  expect(harness.jobOptions).toEqual([{ dir: '/jobs' }]);
  expect(harness.concurrency).toEqual([TWO]);
  expect(harness.envFiles).toEqual([{ root: fixture.root, value: ['a.env'] }]);
  expect(harness.envVars).toEqual([{ key: 'value' }]);
  expect(harness.commandPaths).toEqual([
    {
      concurrency: TWO,
      root: fixture.root,
      value: ['/bin'],
    },
  ]);
  expect(registration.commandEnvFiles).toEqual([
    { index: ZERO, path: '/env-file' },
  ]);
  expect(registration.commandEnvVars).toEqual({ alpha: 'beta' });
  expect(registration.commandPaths).toEqual(['/bin']);
};

const assertEmptyOptions = async (
  fixture: { readonly root: string },
  harness: Ro<RegistrationFactoryHarness>,
  registration: Ro<RegistrationContext>,
): Promise<void> => {
  expect(registration.concurrency).toBe(TWO);
  expect(harness.jobOptions).toEqual([{}]);
  expect(harness.concurrency).toEqual([NO_VALUE]);
  expect(harness.envFiles).toStrictEqual([
    { root: fixture.root, value: NO_VALUE },
  ]);
  expect(harness.envVars).toEqual([NO_VALUE]);
  expect(harness.commandPaths).toStrictEqual([
    {
      concurrency: TWO,
      root: fixture.root,
      value: NO_VALUE,
    },
  ]);
  const gate = registration.permissionGates.gateFor({
    agent: 'agent',
    id: 'call',
    messageID: 'message',
    sessionID: 'session',
  }, 'fs_demo');
  expect(await gate.rules()).toEqual([]);
};

it('wires resolved options, jobs, and runtime into a registration context', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const harness = new RegistrationFactoryHarness(fixture.runtime);
    const registration = await harness.create(wiredContext(harness), fixture.sandbox);
    assertWiring(
      fixture,
      harness,
      registration,
    );
  });
});

it('uses empty options and handles absent permission sources', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const harness = new RegistrationFactoryHarness(fixture.runtime);
    const registration = await harness.create(
      pluginSupport.setupContext(),
      fixture.sandbox,
    );
    await assertEmptyOptions(
      fixture,
      harness,
      registration,
    );
  });
});
