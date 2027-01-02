import { expect, it } from 'vitest';
import { Policy as BuildPolicy } from '@/tools/system/command/build/policy.js';
import { OptionsFor as CageOptionsFor } from '@/tools/system/command/cage/options-for.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { FsError } from '@/core/errors/fs-error.js';
import { TimeUnits } from '@/core/time-units.js';

const DECIDE_TIMEOUT_DAYS = 30;

const DECIDE_TIMEOUT_MS = TimeUnits.millisecondsPerDay * DECIDE_TIMEOUT_DAYS;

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
  {
    access: 'read',
    target: { glob: '/home/**/settings/**' },
  },
  {
    access: 'write',
    target: { glob: '/home/**/settings/**' },
  },
  {
    access: 'exec',
    target: { glob: '/home/**/settings/**' },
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
    externalGlobs: ['/home/**/settings/**'],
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
    fileViolations: true,
    relax: ['signals-same-user', 'no-unix-sockets'],
    violations: true,
  });
  expect(plain.decide).toBeUndefined();
  expect(plain.decidePath).toBeUndefined();
  expect(plain.allow).toBeUndefined();
});

it('builds cage options with a path decider and shared timeout', (): void => {
  /**
   * Handles the decide path operation.
   *
   * @returns The resulting value.
   */
  const decidePath = async (): Promise<boolean> => await Promise.resolve(true);
  const pathOnly = new CageOptionsFor().build(commandFixtures.cagedInput({
    pathDecider: decidePath,
  }));
  expect(pathOnly.decidePath).toBe(decidePath);
  expect(pathOnly.decideTimeoutMs).toBe(DECIDE_TIMEOUT_MS);
  expect(pathOnly.decide).toBeUndefined();
  expect(pathOnly.decideLocal).toBeUndefined();

  /**
   * Handles the network operation.
   *
   * @returns The resulting value.
   */
  const network = async (): Promise<boolean> => await Promise.resolve(true);
  const both = new CageOptionsFor().build(commandFixtures.cagedInput({
    network,
    pathDecider: decidePath,
  }));
  expect(both.decide).toBe(network);
  expect(both.decidePath).toBe(decidePath);
  expect(both.decideTimeoutMs).toBe(DECIDE_TIMEOUT_MS);
});

it('builds cage options with proxied networking and allow-all roots', (): void => {
  /**
   * Handles the decide operation.
   *
   * @returns The resulting value.
   */
  const decide = async (): Promise<boolean> => await Promise.resolve(true);
  const networked = new CageOptionsFor().build(commandFixtures.cagedInput({
    externalRoots: ['/'],
    network: decide,
  }));
  expect(networked.allow).toEqual(['proc-other-processes']);
  expect(networked.fileViolations).toBe(true);
  expect(networked.decide).toBe(decide);
  expect(networked.decideLocal).toBe(true);
  expect(networked.decideTimeoutMs).toBe(DECIDE_TIMEOUT_MS);
});
