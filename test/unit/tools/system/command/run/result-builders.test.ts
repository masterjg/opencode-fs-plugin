import { expect, it } from 'vitest';
import { BlockedHint } from '@/tools/system/command/guards/blocked-hint.js';
import { CommandBody as BuildCommandBody } from '@/tools/system/command/build/command-body.js';
import { CommandMetadata as BuildCommandMetadata } from '@/tools/system/command/build/command-metadata.js';
import { CommandResult as BuildCommandResult } from '@/tools/system/command/build/command-result.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { IO } from '@/core/contracts/io.js';
import { IsSandboxBlocked } from '@/tools/system/command/surface/is-sandbox-blocked.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/support/readonly/ro.js';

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

const RESULT_BUILDER = new BuildCommandResult(
  new BuildCommandMetadata(),
  new BuildCommandBody(new BlockedHint()),
  new IsSandboxBlocked(),
);

const outcome = (): ReturnType<typeof commandFixtures.outcome> => commandFixtures.outcome({
  exitCode: Digits.three,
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
    exitCode: Digits.three,
    externalPaths: ['/external'],
    network: false,
    networkHosts: [],
    networkMode: 'disabled',
    sandboxBlocked: true,
    signal: null,
    timedOut: false,
    violations: Digits.one,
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
  const piped = RESULT_BUILDER.build(report({
    attempt: {
      mode: 'proxy',
      outcome: commandFixtures.outcome({
        exitCode: Digits.zero,
        stdout: Buffer.from('piped'),
      }),
    },
    io: { piped: true },
  }));
  expect(piped.exitCode).toBe(Digits.zero);
  expect(piped.stdout.toString()).toBe('piped');
  const failed = RESULT_BUILDER.build(report({
    attempt: {
      mode: 'disabled',
      outcome: commandFixtures.outcome({ exitCode: Digits.one }),
    },
    io: { piped: true },
  }));
  expect(failed.exitCode).toBe(Digits.one);
});

it('builds direct JSON results', (): void => {
  const direct = RESULT_BUILDER.build(report({
    attempt: {
      mode: 'disabled',
      outcome: commandFixtures.outcome({ stdout: Buffer.from('direct') }),
    },
  }));
  expect(direct.exitCode).toBe(Digits.zero);
  expect(JSON.parse(direct.stdout.toString())).toMatchObject({
    command: 'cmd',
    stdout: 'direct',
  });
});
