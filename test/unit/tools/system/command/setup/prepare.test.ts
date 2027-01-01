import * as path from 'node:path';
import { expect, it } from 'vitest';
import { approvalFixtures } from '@support/tools/system/command/approval-fixtures.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { PrepareCommand } from '@/tools/system/command/execution/prepare-command.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';

const ENV_FILE_INDEX = 2;

const PREPARE_CONCURRENCY = 2;

const PLUGIN_ENV = commandFixtures.env([['PLUGIN_VAR', 'plugin']]);

const SYSTEM_PATH = commandFixtures.env([['PATH', '/usr/bin:/bin']]);

it('tracks network assertions and external path approvals', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, gate }): Promise<void> => {
    const approvals = new NetworkApprovals(ctx.permissionFor('fs_command_network'));
    expect(approvals.resources).toEqual([]);
    expect(approvals.approved).toEqual([]);
    await approvals.assert('host-a');
    await approvals.assert('host-a');
    await approvals.assert('host-b');
    expect(approvals.resources).toEqual(['host-a', 'host-b']);
    expect(gate.trusted).toEqual([]);
    approvals.approve([{ full: '/first' }, { full: '/first' }]);
    approvals.approve([{ full: '/second' }, { full: '/first' }]);
    expect(approvals.approved).toEqual([
      { full: '/first' },
      { full: '/second' },
    ]);
  });
});

it('asserts network hosts only when egress rules exist', async (): Promise<void> => {
  await approvalFixtures.assertEgressHost(
    approvalFixtures.egressGate(
      'fs_command_network',
      '*',
      'deny',
    ),
    'host-c',
  );
  await approvalFixtures.assertEgressHost(
    approvalFixtures.egressGate(
      'fs_*',
      'host-?',
      'deny',
    ),
    'host-d',
  );
});

it('asserts network hosts when an ask rule matches', async (): Promise<void> => {
  await approvalFixtures.assertEgressHost(
    approvalFixtures.egressGate(
      'fs_command_network',
      '*',
      'ask',
    ),
    'host-e',
  );
  await approvalFixtures.assertEgressHost(
    approvalFixtures.egressGate(
      'fs_*',
      'host-?',
      'ask',
    ),
    'host-f',
  );
});

it('asserts the executable name through the fs_command gate', async (): Promise<void> => {
  await contextFixture.withContext(async ({
    ctx,
    gate,
    runtime,
  }): Promise<void> => {
    const prepared: PreparedCagedCommand = await new PrepareCommand().prepare(ctx, { command: 'true' });
    expect(gate.trusted).toEqual([['true']]);
    await runtime.fs.rm(prepared.tempDir, { force: true, recursive: true });
  }, { env: SYSTEM_PATH });
});

it('propagates fs_command permission rejection from preparation', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await expect(new PrepareCommand().prepare(ctx, { command: 'true' }))
      .rejects.toThrow('denied');
  }, { permission: commandFixtures.rejectTrustedGate });
});

it('prepares validated command inputs', async (): Promise<void> => {
  await contextFixture.withContext(async ({
    ctx,
    root,
    runtime,
  }): Promise<void> => {
    const prepared: PreparedCagedCommand = await new PrepareCommand().prepare(ctx, {
      args: ['-x'],
      command: 'true',
      cwd: '.',
      envVars: commandFixtures.env([['PER_CALL', 'yes']]),
    });
    try {
      expect(prepared).toMatchObject({
        args: ['-x'],
        command: 'true',
        cwd: await runtime.fs.realpath(root),
        envVars: commandFixtures.env([['PER_CALL', 'yes']]),
      });
      expect(path.dirname(prepared.tempDir)).toBe(ctx.tmpdir);
    } finally {
      await runtime.fs.rm(prepared.tempDir, { force: true, recursive: true });
    }
  }, {
    commandEnvVars: PLUGIN_ENV,
    env: SYSTEM_PATH,
  });
});

it('uses configured command paths before PATH', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const prepared = await new PrepareCommand().prepare(ctx, { command: 'true' });
    try {
      expect(prepared.commandPaths).toEqual(['/usr/bin']);
      expect(prepared.executable.path.startsWith('/usr/bin/')).toBe(true);
    } finally {
      await ctx.runtime.fs.rm(prepared.tempDir, { force: true, recursive: true });
    }
  }, {
    commandPaths: ['/usr/bin'],
    concurrency: PREPARE_CONCURRENCY,
    env: {},
  });
});

it('loads configured env files during preparation', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const envFile: string = path.join(parts.root, 'command.env');
    await parts.runtime.fs.writeFile(envFile, 'FROM_FILE=value\n');
    const prepared = await new PrepareCommand().prepare({
      ...parts.ctx,
      commandEnvFiles: [{ index: ENV_FILE_INDEX, path: envFile }],
    }, { command: 'true' });
    try {
      expect(prepared.fileEnvVars).toEqual(commandFixtures.env([['FROM_FILE', 'value']]));
    } finally {
      await parts.runtime.fs.rm(prepared.tempDir, {
        force: true,
        recursive: true,
      });
    }
  }, { env: SYSTEM_PATH });
});
