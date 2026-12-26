import type { GateOutcome } from './gate-outcome.js';
import type { PermissionContext } from '@/core/permissions/permission-context.js';
import { permissionGateFixtures } from './permission-gate-fixtures.js';
import type { PermissionRules } from '@/core/permissions/permission-rules.js';
import type { PermissionRulesReader } from '@/core/permissions/permission-rules-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const internalScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withInternalGate(
  'fs_cp',
  async ({
    gate,
    requests,
    sandbox,
  }): Promise<GateOutcome> => {
    const target = await sandbox.resolveForCreate('dir/file');
    await gate.assert([{ boundary: target.full, target }]);
    return permissionGateFixtures.outcome(
      'internal paths',
      [permissionGateFixtures.expected('fs_cp', ['dir/file'])],
      requests,
    );
  },
);

const emptyScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withInternalGate(
  'fs_pipe',
  async ({ gate, requests }): Promise<GateOutcome> => {
    await gate.assert([]);
    return permissionGateFixtures.outcome(
      'empty entries wildcard',
      [permissionGateFixtures.expected('fs_pipe', ['*'])],
      requests,
    );
  },
);

const trustedScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withInternalGate(
  'fs_mktemp',
  async ({ gate, requests }): Promise<GateOutcome> => {
    await gate.assertTrusted(['/tmp/opencode/*']);
    await gate.assertTrusted([]);
    return permissionGateFixtures.outcome(
      'trusted paths and wildcard',
      [
        permissionGateFixtures.expected('fs_mktemp', ['/tmp/opencode/*']),
        permissionGateFixtures.expected('fs_mktemp', ['*']),
      ],
      requests,
    );
  },
);

const networkScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withInternalGate(
  'fs_command_network',
  async ({ gate, requests }): Promise<GateOutcome> => {
    await gate.assertTrusted(['registry.npmjs.org']);
    return permissionGateFixtures.outcome(
      'network host resource',
      [permissionGateFixtures.expected('fs_command_network', ['registry.npmjs.org'])],
      requests,
    );
  },
);

const tarScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withInternalGate(
  'fs_tar',
  async ({
    factory,
    requests,
    sandbox,
  }): Promise<GateOutcome> => {
    const target = await sandbox.resolveForCreate('archive.tar');
    await factory.gateFor(permissionGateFixtures.context, 'fs_tar').assert([
      {
        boundary: target.full,
        resource: 'archive.tar',
        target,
      },
    ]);
    return permissionGateFixtures.outcome(
      'explicit path resource via factory',
      [permissionGateFixtures.expected('fs_tar', ['archive.tar'])],
      requests,
    );
  },
);

const runCases = async (): Promise<readonly GateOutcome[]> => [
  await internalScenario(),
  await emptyScenario(),
  await trustedScenario(),
  await networkScenario(),
  await tarScenario(),
];

const readRules = async (): Promise<{
  readonly absent: PermissionRules;
  readonly identities: readonly PermissionContext[];
  readonly provided: PermissionRules;
}> => {
  const identities: PermissionContext[] = [];
  const reader: PermissionRulesReader = {
    read: async (identity: Ro<PermissionContext>): Promise<PermissionRules> => {
      await Promise.resolve();
      identities.push({ ...identity });
      return permissionGateFixtures.expectedRules;
    },
  };
  let absent: PermissionRules = [];
  await permissionGateFixtures.withInternalGateVoid('fs_command', async ({ gate }): Promise<void> => {
    absent = await gate.rules();
  });
  let provided: PermissionRules = [];
  await permissionGateFixtures.withInternalGateVoid('fs_command', async ({ gate }): Promise<void> => {
    provided = await gate.rules();
  }, reader);
  return {
    absent,
    identities,
    provided,
  };
};

/** Shared internal and trusted-resource permission gate scenarios. */
export const permissionGateInternalSupport = {
  readRules,
  runCases,
};
