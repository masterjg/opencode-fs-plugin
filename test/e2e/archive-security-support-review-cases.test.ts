import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { type GatedRun, runGated } from '../gated.js';
import {
  magic0,
  magic0o6000,
  magic0o6755,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';

const denyExtraction = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  sb: DeepReadonly<support.Fixture['sb']>,
): Promise<GatedRun> => {
  const action: string = support.action(testCase.label);
  return await runGated(
    testCase.extractSpec,
    testCase.extract,
    sb,
    (request: PermissionAssertInput): boolean => request.action === action && request.resources.includes('out/b'),
  );
};

const preflightTest = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  fixture: DeepReadonly<support.Fixture>,
): Promise<void> => {
  const { root, sb } = fixture;
  await fs.writeFile(path.join(root, 'a'), 'a');
  await fs.writeFile(path.join(root, 'b'), 'b');
  await support.run(
    testCase.createSpec,
    testCase.create,
    sb,
  );
  const action: string = support.action(testCase.label);
  const denied: GatedRun = await denyExtraction(testCase, sb);
  expect(errorOf(denied.error).message).toBe('permission denied by test');
  const memberRequest: PermissionAssertInput | undefined = denied.requests.find(
    (request: PermissionAssertInput): boolean => request.action === action && request.resources.includes('out/b'),
  );
  expect(memberRequest?.resources).toEqual(expect.arrayContaining(['out/a', 'out/b']));
  await eachSequential(['out/a', 'out/b'], async (member): Promise<void> => {
    await support.missing(path.join(root, member));
  });
};

const prepareFileLinkCase = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  fixture: DeepReadonly<support.Fixture>,
): Promise<string> => {
  const member: string = testCase.label === 'ar' ? 'source' : 'file';
  if (testCase.label === 'ar') {
    await fs.writeFile(path.join(fixture.root, member), 'x');
  }
  await support.run(
    testCase.createSpec,
    testCase.create,
    fixture.sb,
  );
  await fs.mkdir(path.join(fixture.root, 'out'));
  await fs.symlink(fixture.outsideFile, path.join(
    fixture.root,
    'out',
    member,
  ));
  return member;
};

const verifyFileLinkRefusal = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  fixture: DeepReadonly<support.Fixture>,
  member: string,
): Promise<void> => {
  support.noRequest(await support.run(
    testCase.extractSpec,
    testCase.extract,
    fixture.sb,
    'archive',
  ), `out/${member}`);
  await support.file(fixture.outsideFile, 'outside-original');
  await support.link(path.join(
    fixture.root,
    'out',
    member,
  ));
  expect(await fs.readdir(fixture.outside)).toEqual(['target.txt']);
};

const fileLinkTest = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  fixture: DeepReadonly<support.Fixture>,
): Promise<void> => {
  const member: string = await prepareFileLinkCase(testCase, fixture);
  await verifyFileLinkRefusal(
    testCase,
    fixture,
    member,
  );
};

const directoryLinkTest = async (
  testCase: DeepReadonly<support.ArchiveCase>,
  fixture: DeepReadonly<support.Fixture>,
): Promise<void> => {
  await fs.mkdir(path.join(fixture.root, 'dir'));
  await support.run(
    testCase.createSpec,
    testCase.create,
    fixture.sb,
  );
  await support.trap(
    fixture.root,
    fixture.outside,
    'dir',
  );
  await support.run(
    testCase.extractSpec,
    testCase.extract,
    fixture.sb,
    'archive',
  );
  const trapped: string = path.join(fixture.root, 'out/dir');
  await support.link(trapped);
  await support.file(fixture.outsideFile, 'outside-original');
};

support.defineArchiveTests([
  ...support.PREFLIGHT_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'final review hardening',
    `plans every ${testCase.label} extraction target before writing`,
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await preflightTest(testCase, fixture),
  ]),
  ...support.FILE_LINK_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'final review hardening',
    `refuses a ${testCase.label} file destination final symlink`,
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await fileLinkTest(testCase, fixture),
  ]),
  ...support.DIRECTORY_LINK_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'final review hardening',
    `refuses a ${testCase.label} directory destination final symlink`,
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await directoryLinkTest(testCase, fixture),
  ]),
  ...support.MODE_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'final review hardening',
    `strips setuid/setgid on ${testCase.label} extraction`,
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const source: string = path.join(root, 'setuid');
      await fs.writeFile(source, '#!/bin/sh\n');
      await fs.chmod(source, magic0o6755);
      await support.specialMode(source, magic0o6000);
      await support.createThenExtract(testCase, sb);
      const extracted: string = path.join(root, 'out/setuid');
      await support.specialMode(extracted, magic0);
      await support.file(extracted, '#!/bin/sh\n');
    },
  ]),
]);
