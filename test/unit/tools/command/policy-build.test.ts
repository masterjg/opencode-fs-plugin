import { expect, it } from 'vitest';
import { BuildPolicy } from '@/tools/command/build-policy.js';
import { CageOptionsFor } from '@/tools/command/cage-options-for.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';

const DECIDE_TIMEOUT_MS = SIXTY * THOUSAND;

const expectedRules = [
  {
    access: 'exec',
    target: { subpath: '/tool/bin' },
  },
  {
    access: 'read',
    target: { subpath: '/cmd' },
  },
  {
    access: 'write',
    target: { subpath: '/tmp/temp' },
  },
  {
    access: 'write',
    target: { subpath: '/work' },
  },
  {
    access: 'write',
    target: { subpath: '/allowed' },
  },
  {
    access: 'read',
    target: { subpath: '/ext' },
  },
];

it('rejects an invalid preset policy document', (): void => {
  const builder = new BuildPolicy();
  expect((): unknown => builder.build(commandFixtures.cagedInput(), null)).toThrow(FsError);
  expect((): unknown => builder.build(commandFixtures.cagedInput(), {})).toThrow(
    'Invalid procage policy document.',
  );
});

it('builds a policy with exec, command, write, and external roots', (): void => {
  const input = commandFixtures.cagedInput({
    allowed: [{ full: '/allowed' }],
    commandPaths: ['/cmd'],
    cwd: '/work',
    executable: commandFixtures.executable({ path: '/tool/bin/cmd', real: '/real/bin/cmd' }),
    externalRoots: ['/ext'],
    tempDir: '/tmp/temp',
  });
  const doc = new BuildPolicy().build(input, commandFixtures.policyDocument());
  expect(doc.net).toBe('none');
  expect(doc.waive).toContain('secrets');
  expect(doc.fs).toEqual(expect.arrayContaining(expectedRules));
});

it('builds cage options without networking', (): void => {
  const plain = new CageOptionsFor().build(commandFixtures.cagedInput());
  expect(plain).toMatchObject({
    acceptSpawnSnapshot: true,
    relax: ['signals-same-user', 'no-unix-sockets'],
    violations: true,
  });
  expect(plain.decide).toBeUndefined();
  expect(plain.allow).toBeUndefined();
});

it('builds cage options with proxied networking and allow-all roots', (): void => {
  const decide = async (): Promise<boolean> => await Promise.resolve(true);
  const networked = new CageOptionsFor().build(commandFixtures.cagedInput({
    externalRoots: ['/'],
    network: decide,
  }));
  expect(networked.allow).toEqual(['proc-other-processes']);
  expect(networked.decide).toBe(decide);
  expect(networked.decideLocal).toBe(true);
  expect(networked.decideTimeoutMs).toBe(DECIDE_TIMEOUT_MS);
});
