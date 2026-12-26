import * as path from 'node:path';
import { makeWriter, withRootRuntime } from './sandbox-support.js';
import { DefaultProjectRootLocator } from '@/core/sandbox/default-project-root-locator.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';

/** Project root locator fixture. */
export interface ProjectRootFixture {
  readonly locator: DefaultProjectRootLocator;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

/** Project-root marker scenario used by locator tests. */
export interface ProjectRootScenario {
  readonly marker: string;
  readonly nested: string;
}

/** Project marker scenarios for locating enclosing repositories. */
export const PROJECT_ROOT_SCENARIOS: readonly ProjectRootScenario[] = [
  { marker: '.git/HEAD', nested: 'a/b' },
  { marker: '.hg/store', nested: '' },
];

/** Runs a test with a project root locator and temporary root. */
export const withProjectRootLocator = async function withProjectRootLocator(
  run: (fixture: Ro<ProjectRootFixture>) => void | Promise<void>,
): Promise<void> {
  await withRootRuntime('fs-project-root-', async (runtime, root): Promise<void> => {
    const locator = new DefaultProjectRootLocator(runtime);
    await run({
      locator,
      root,
      runtime,
      write: makeWriter(runtime, root),
    });
  });
};

const findProjectRootForScenario = async function findProjectRootForScenario(
  scenario: Ro<ProjectRootScenario>,
): Promise<{ readonly found: string; readonly root: string }> {
  let found: string = '';
  let rootPath: string = '';
  await withProjectRootLocator(async ({
    locator,
    root,
    runtime,
    write,
  }): Promise<void> => {
    await write(scenario.marker);
    const start: string = scenario.nested === '' ? root : path.join(root, scenario.nested);
    if (scenario.nested !== '') {
      await runtime.fs.mkdir(start, { recursive: true });
    }
    found = await locator.find(start);
    rootPath = root;
  });
  return { found, root: rootPath };
};

/** Resolves all project-root scenarios and returns found/root pairs. */
export const projectRootFindings = async function projectRootFindings(): Promise<
  readonly { readonly found: string; readonly root: string }[]
> {
  return await Promise.all(PROJECT_ROOT_SCENARIOS.map(findProjectRootForScenario));
};
