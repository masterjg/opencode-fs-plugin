import * as path from 'node:path';
import type { Outcome as GateOutcome } from '@support/permissions/gate/outcome.js';
import { fixtures as permissionGateFixtures } from '@support/permissions/gate/fixtures.js';

const externalScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withOutsideGate(
  'fs_rm',
  async ({
    gate,
    requests,
    runtime,
    sandbox,
  }, fixture): Promise<GateOutcome> => {
    await runtime.fs.mkdir(path.join(fixture.outsideDir, '.git'));
    const target = await sandbox.resolveExisting(fixture.outsideFile);
    await gate.assert([{ boundary: fixture.outsideDir, target }]);
    return permissionGateFixtures.outcome(
      'external boundary save roots',
      [
        permissionGateFixtures.expected('external_directory', [`${fixture.outsideDir}/*`]),
        permissionGateFixtures.expected('fs_rm', [fixture.outsideFile]),
      ],
      requests,
    );
  },
);

const dedupeScenario = async (): Promise<GateOutcome> => await permissionGateFixtures.withOutsideGate(
  'fs_cp',
  async ({
    gate,
    requests,
    sandbox,
  }, fixture): Promise<GateOutcome> => {
    const target = await sandbox.resolveExisting(fixture.outsideFile);
    await gate.assert([
      { boundary: fixture.outsideDir, target },
      { boundary: fixture.outsideDir, target },
    ]);
    return permissionGateFixtures.outcome(
      'deduplicated resources and boundaries',
      [
        permissionGateFixtures.expected('external_directory', [`${fixture.outsideDir}/*`]),
        permissionGateFixtures.expected('fs_cp', [fixture.outsideFile]),
      ],
      requests,
    );
  },
);

const runCases = async (): Promise<readonly GateOutcome[]> => [
  await externalScenario(),
  await dedupeScenario(),
];

/** Shared external-boundary permission gate scenarios. */
export const externalSupport = { runCases };
