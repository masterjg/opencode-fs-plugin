import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  ArchiveCase,
  Fixture,
} from './archive-security-support-model.js';
import {
  denied,
  external,
  file,
  missing,
} from './archive-security-support-assert.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { deniedRun } from './archive-security-support-gate.js';
import { dirLink } from './archive-security-support-fixture.js';

/**
 * Verifies root and child extraction symlink escapes are blocked.
 *
 * @param testCase - Archive case.
 * @param fixture - Test fixture.
 * @returns Resolves after checking.
 */
export const rootAndChild = async function rootAndChild(
  testCase: DeepReadonly<ArchiveCase>,
  fixture: DeepReadonly<Fixture>,
): Promise<void> {
  const {
    root,
    outside,
    sb,
  }: Fixture = fixture;
  await dirLink(path.join(root, 'out'), outside);
  denied(await deniedRun(
    testCase.extractSpec,
    testCase.extract,
    sb,
  ));
  await missing(path.join(outside, 'dir/file'));
  await fs.rm(path.join(root, 'out'), { force: true, recursive: true });
  await fs.mkdir(path.join(root, 'out'));
  await dirLink(path.join(root, 'out/dir'), outside);
  external(await deniedRun(
    testCase.extractSpec,
    testCase.extract,
    sb,
  ), outside);
  await file(path.join(outside, 'target.txt'), 'outside-original');
  await missing(path.join(outside, 'file'));
};
