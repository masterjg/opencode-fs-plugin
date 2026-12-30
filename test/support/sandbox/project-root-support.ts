import * as path from 'node:path';
import type { Ro } from '@/core/readonly/ro.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { VcsMarkerProjectRootLocator } from '@/core/sandbox/workspace/vcs-marker-project-root-locator.js';

interface ProjectRootFixture {
  readonly locator: VcsMarkerProjectRootLocator;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface ProjectRootScenario {
  readonly marker: string;
  readonly nested: string;
}

const PROJECT_ROOT_SCENARIOS: readonly ProjectRootScenario[] = [
  { marker: '.git/HEAD', nested: 'a/b' },
  { marker: '.hg/store', nested: '' },
];

/**
 * Handles the with project root locator operation.
 *
 * @param run The run input.
 */
const withProjectRootLocator = async function withProjectRootLocator(
  run: (fixture: Ro<ProjectRootFixture>) => void | Promise<void>,
): Promise<void> {
  await sandboxSupport.withRootRuntime('fs-project-root-', async (runtime, root): Promise<void> => {
    const locator = new VcsMarkerProjectRootLocator(runtime);
    await run({
      locator,
      root,
      runtime,
      write: sandboxSupport.makeWriter(runtime, root),
    });
  });
};

/**
 * Finds the project root for scenario.
 *
 * @param scenario The scenario input.
 * @returns The resulting value.
 */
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

/**
 * Handles the project root findings operation.
 *
 * @returns The resulting value.
 */
const projectRootFindings = async function projectRootFindings(): Promise<
  readonly { readonly found: string; readonly root: string }[]
> {
  return await Promise.all(PROJECT_ROOT_SCENARIOS.map(findProjectRootForScenario));
};

/**
 * Shared project-root locator test fixtures.
 */
export const projectRootSupport = {
  projectRootFindings,
  withProjectRootLocator,
};
