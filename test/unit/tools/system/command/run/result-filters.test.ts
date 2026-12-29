import { expect, it } from 'vitest';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DiscoverExternalPaths } from '@/tools/system/command/approval/discover-external-paths.js';
import { FilterViolations } from '@/tools/system/command/guards/filter-violations.js';
import { IsSandboxBlocked } from '@/tools/system/command/surface/is-sandbox-blocked.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('keeps network and absolute violation targets', (): void => {
  const kept = new FilterViolations().filter([
    commandFixtures.violation({ operation: 'network-outbound', target: null }),
    commandFixtures.violation({ target: '/abs/path' }),
    commandFixtures.violation({
      kind: 'read',
      operation: 'openat',
      target: '/sys/devices/system/cpu/online',
    }),
    commandFixtures.violation({ target: 'relative' }),
  ]);
  expect(kept).toHaveLength(TWO);
  expect(kept[ZERO]?.target).toBeNull();
  expect(kept[ONE]?.target).toBe('/abs/path');
});

it('keeps inet violation targets and drops relative ones', (): void => {
  const kept = new FilterViolations().filter([
    commandFixtures.violation({ target: 'AF_INET6' }),
    commandFixtures.violation({ target: 'AF_INET' }),
    commandFixtures.violation({ operation: 'read', target: null }),
  ]);
  expect(kept.map((violation): string | null => violation.target)).toEqual([
    'AF_INET6',
    'AF_INET',
  ]);
});

it('detects sandbox block state from violations, exit code, and stderr', (): void => {
  const checker = new IsSandboxBlocked();
  expect(checker.blocked(commandFixtures.outcome({
    exitCode: ZERO,
    violations: [commandFixtures.violation()],
  }))).toBe(true);
  expect(checker.blocked(commandFixtures.outcome({ exitCode: ZERO }))).toBe(false);
  expect(checker.blocked(commandFixtures.outcome({
    exitCode: TWO,
    stderr: Buffer.from('Permission denied'),
  }))).toBe(true);
  expect(checker.blocked(commandFixtures.outcome({
    exitCode: TWO,
    stderr: Buffer.from('other failure'),
  }))).toBe(false);
});

it('skips non-write, relative, and in-sandbox violation targets', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, root }): Promise<void> => {
    await Promise.resolve();
    const paths = new DiscoverExternalPaths().discover(ctx, commandFixtures.outcome({
      violations: [
        commandFixtures.violation({
          kind: 'read',
          operation: 'read',
          target: '/outside/read',
        }),
        commandFixtures.violation({ target: null }),
        commandFixtures.violation({ target: 'relative' }),
        commandFixtures.violation({ target: root }),
        commandFixtures.violation({ target: `${root}/inside` }),
      ],
    }));
    expect(paths).toEqual([]);
  });
});

it('normalizes and deduplicates external write targets', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const found = new DiscoverExternalPaths().discover(
      ctx,
      commandFixtures.outcome({
        violations: [
          commandFixtures.violation({ target: '/outside/*' }),
          commandFixtures.violation({ target: '/outside/**' }),
          commandFixtures.violation({
            operation: 'openat',
            target: '/linux-write',
          }),
        ],
      }),
    );
    expect(found).toEqual(['/outside', '/linux-write']);
  });
});
