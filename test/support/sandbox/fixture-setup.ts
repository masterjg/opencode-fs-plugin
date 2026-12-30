import * as path from 'node:path';
import type { Dirent } from 'node:fs';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import type { TestRuntime } from '@support/test-runtime.js';

/**
 * Writes the file at.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @param relative The relative input.
 * @param content The content input.
 * @returns The resulting value.
 */
const writeFileAt = async function writeFileAt(
  runtime: Ro<Runtime>,
  dir: string,
  relative: string,
  content: string,
): Promise<string> {
  const full: string = path.join(dir, relative);
  await runtime.fs.mkdir(path.dirname(full), { recursive: true });
  await runtime.fs.writeFile(full, content);
  return full;
};

/**
 * Creates the writer.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeWriter = function makeWriter(
  runtime: Ro<Runtime>,
  dir: string,
): (relative: string, content?: string) => Promise<string> {
  return async (relative: string, content: string = 'x'): Promise<string> => await writeFileAt(
    runtime,
    dir,
    relative,
    content,
  );
};

/**
 * Creates the mkdir.
 *
 * @param runtime The runtime input.
 * @param dir The dir input.
 * @returns The resulting value.
 */
const makeMkdir = function makeMkdir(
  runtime: Ro<Runtime>,
  dir: string,
): (relative: string) => Promise<string> {
  return async (relative: string): Promise<string> => {
    const target: string = path.join(dir, relative);
    await runtime.fs.mkdir(target, { recursive: true });
    return target;
  };
};

/**
 * Creates the link.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @returns The resulting value.
 */
const makeLink = function makeLink(
  runtime: Ro<Runtime>,
  root: string,
): (relative: string, target: string) => Promise<string> {
  return async (relative: string, target: string): Promise<string> => {
    const full: string = path.join(root, relative);
    await runtime.fs.symlink(target, full);
    return full;
  };
};

/**
 * Creates the fixture.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @param sandbox The sandbox input.
 * @returns The resulting value.
 */
const makeFixture = function makeFixture(
  runtime: Ro<TestRuntime>,
  root: string,
  sandbox: Sandbox,
): SandboxFixture {
  return {
    link: makeLink(runtime, root),
    root,
    runtime,
    sandbox,
    write: makeWriter(runtime, root),
  };
};

/**
 * Handles the entry names operation.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const entryNames = (entries: Ro<readonly Dirent[]>): string[] => entries.map(
  (entry: Ro<Dirent>): string => entry.name,
);

/**
 * Shared sandbox fixture file builders.
 */
export const fixtureSetup = {
  entryNames,
  makeFixture,
  makeLink,
  makeMkdir,
  makeWriter,
};
