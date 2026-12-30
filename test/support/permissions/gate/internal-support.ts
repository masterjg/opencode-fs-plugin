import type { Outcome as GateOutcome } from '@support/permissions/gate/outcome.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import { fixtures as permissionGateFixtures } from '@support/permissions/gate/fixtures.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Reader as PermissionRulesReader } from '@/core/permissions/rule/reader.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Handles the internal scenario operation.
 *
 * @returns The resulting value.
 */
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

/**
 * Handles the empty scenario operation.
 *
 * @returns The resulting value.
 */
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

/**
 * Handles the trusted scenario operation.
 *
 * @returns The resulting value.
 */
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

/**
 * Handles the network scenario operation.
 *
 * @returns The resulting value.
 */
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

/**
 * Handles the tar scenario operation.
 *
 * @returns The resulting value.
 */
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

/**
 * Runs the cases.
 *
 * @returns The resulting value.
 */
const runCases = async (): Promise<readonly GateOutcome[]> => [
  await internalScenario(),
  await emptyScenario(),
  await trustedScenario(),
  await networkScenario(),
  await tarScenario(),
];

/**
 * Reads the rules.
 *
 * @returns The resulting value.
 */
const readRules = async (): Promise<{
  readonly absent: PermissionRules;
  readonly identities: readonly PermissionContext[];
  readonly provided: PermissionRules;
}> => {
  const identities: PermissionContext[] = [];
  const reader: PermissionRulesReader = {
    /**
     * Reads the configured value.
     *
     * @param identity The identity input.
     * @returns The resulting value.
     */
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

/**
 * Shared internal and trusted-resource permission gate scenarios.
 */
export const internalSupport = {
  readRules,
  runCases,
};
