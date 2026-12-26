import { expect, it } from 'vitest';
import { projectRootSupport } from '@support/sandbox/project-root-support.js';

it('returns the directory when no project marker is found', async (): Promise<void> => {
  await projectRootSupport.withProjectRootLocator(async ({ locator, root }): Promise<void> => {
    expect(await locator.find(root)).toBe(root);
  });
});

it('finds git and mercurial markers in parent directories', async (): Promise<void> => {
  const findings = await projectRootSupport.projectRootFindings();
  expect(findings.every((finding): boolean => finding.found === finding.root)).toBe(true);
});
