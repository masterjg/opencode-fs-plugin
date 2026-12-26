import { expect, it } from 'vitest';
import {
  projectRootFindings,
  withProjectRootLocator,
} from '@support/sandbox/project-root-support.js';

it('returns the directory when no project marker is found', async (): Promise<void> => {
  await withProjectRootLocator(async ({ locator, root }): Promise<void> => {
    expect(await locator.find(root)).toBe(root);
  });
});

it('finds git and mercurial markers in parent directories', async (): Promise<void> => {
  const findings = await projectRootFindings();
  expect(findings.every((finding): boolean => finding.found === finding.root)).toBe(true);
});
