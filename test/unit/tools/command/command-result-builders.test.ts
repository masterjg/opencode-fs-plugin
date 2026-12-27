import { expect, it } from 'vitest';
import { BlockedHint } from '@/tools/command/blocked-hint.js';
import { BuildCommandBody } from '@/tools/command/build-command-body.js';
import { BuildCommandMetadata } from '@/tools/command/build-command-metadata.js';
import { BuildCommandResult } from '@/tools/command/build-command-result.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import type { CommandReport } from '@/tools/command/command-report.js';
import type { IO } from '@/core/contracts/io.js';
import { IsSandboxBlocked } from '@/tools/command/is-sandbox-blocked.js';
import type { NetworkApprovals } from '@/tools/command/network-approvals.js';
import type { NetworkAttempt } from '@/tools/command/network-attempt.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { THREE } from '@/core/support/numbers/three.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface ReportParts {
  readonly attempt?: NetworkAttempt;
  readonly io?: IO;
  readonly network?: NetworkApprovals;
}

const report = (parts: Ro<ReportParts> = {}): CommandReport => ({
  attempt: parts.attempt ?? {
    mode: 'disabled',
    outcome: commandFixtures.outcome(),
  },
  invocation: {
    args: ['arg'],
    command: 'cmd',
  },
  io: parts.io ?? {},
  network: parts.network ?? commandFixtures.approvals([{ full: '/external' }]),
});

const outcome = (): ReturnType<typeof commandFixtures.outcome> => commandFixtures.outcome({
  exitCode: THREE,
  stderr: Buffer.from('err'),
  stdout: Buffer.from('out'),
  violations: [commandFixtures.violation()],
});

it('builds disabled metadata without a network reason', (): void => {
  const metadata = new BuildCommandMetadata().build(
    report(),
    outcome(),
    true,
  );
  expect(metadata).toMatchObject({
    aborted: false,
    args: ['arg'],
    command: 'cmd',
    exitCode: THREE,
    externalPaths: ['/external'],
    network: false,
    networkHosts: [],
    networkMode: 'disabled',
    sandboxBlocked: true,
    signal: null,
    timedOut: false,
    violations: ONE,
  });
  expect('networkReason' in metadata).toBe(false);
});

it('builds proxied metadata with a fallback reason', (): void => {
  const target = outcome();
  const metadata = new BuildCommandMetadata().build(report({
    attempt: {
      mode: 'proxy',
      outcome: target,
      reason: 'fallback',
    },
  }), target, false);
  expect(metadata).toMatchObject({
    network: true,
    networkMode: 'proxy',
    networkReason: 'fallback',
  });
});

it('builds direct bodies with optional sandbox hints', (): void => {
  const metadata = new BuildCommandMetadata().build(
    report(),
    commandFixtures.outcome(),
    false,
  );
  const output = commandFixtures.outcome({
    stderr: Buffer.from('err'),
    stdout: Buffer.from('out'),
  });
  const builder = new BuildCommandBody(new BlockedHint());
  const plain = builder.build(
    metadata,
    'disabled',
    output,
    false,
  );
  expect(plain).toMatchObject({
    stderr: 'err',
    stdout: 'out',
  });
  expect('hint' in plain).toBe(false);
  const blocked = builder.build(
    metadata,
    'proxy',
    output,
    true,
  );
  expect(blocked.hint).toContain('fs_command_network');
});

it('builds piped results with zero and non-zero exit codes', (): void => {
  const builder = new BuildCommandResult(
    new BuildCommandMetadata(),
    new BuildCommandBody(new BlockedHint()),
    new IsSandboxBlocked(),
  );
  const piped = builder.build(report({
    attempt: {
      mode: 'proxy',
      outcome: commandFixtures.outcome({
        exitCode: ZERO,
        stdout: Buffer.from('piped'),
      }),
    },
    io: { piped: true },
  }));
  expect(piped.exitCode).toBe(ZERO);
  expect(piped.stdout.toString()).toBe('piped');
  const failed = builder.build(report({
    attempt: {
      mode: 'disabled',
      outcome: commandFixtures.outcome({ exitCode: ONE }),
    },
    io: { piped: true },
  }));
  expect(failed.exitCode).toBe(ONE);
});

it('builds direct JSON results', (): void => {
  const builder = new BuildCommandResult(
    new BuildCommandMetadata(),
    new BuildCommandBody(new BlockedHint()),
    new IsSandboxBlocked(),
  );
  const direct = builder.build(report({
    attempt: {
      mode: 'disabled',
      outcome: commandFixtures.outcome({ stdout: Buffer.from('direct') }),
    },
  }));
  expect(direct.exitCode).toBe(ZERO);
  expect(JSON.parse(direct.stdout.toString())).toMatchObject({
    command: 'cmd',
    stdout: 'direct',
  });
});
