import * as path from 'node:path';
import { readToolSupport } from '@support/tools/filesystem/read-tool-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { Stats } from 'node:fs';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';

/**
 * Base fixture fields provided by the shared read-tool fixture.
 */
type BaseFixture = SandboxFixture<Runtime>;

/**
 * Complete filesystem fixture with mutation, query, and invocation helpers.
 */
interface ReadFixture extends Omit<WriteFixture, 'exists' | 'read' | 'stat' | 'utimes'> {
  readonly readFile: (relative: string) => Promise<string>;
  readonly run: <I>(tool: Ro<ToolSpec<I>>, input: NoInfer<Ro<I>>) => Promise<ToolResult>;
  readonly utimes: (relative: string, date: Ro<Date>) => Promise<void>;
}

/**
 * Joins a fixture root and relative path.
 *
 * @param root The root input.
 * @param relative The relative input.
 * @returns The resulting value.
 */
const fixturePath = function fixturePath(root: string, relative: string): string {
  return path.join(root, relative);
};

/**
 * Builds fixture path mutation helpers.
 *
 * @param base The base argument.
 * @returns The resulting value.
 */
const makeInputOperations = function makeInputOperations(
  base: Ro<BaseFixture>,
): Pick<ReadFixture, 'chmod' | 'mkdir' | 'utimes'> {
  return {
    /**
     * Handles the chmod operation.
     *
     * @param relative The relative input.
     * @param mode The mode input.
     */
    chmod: async (relative: string, mode: number): Promise<void> => {
      await base.runtime.fs.chmod(fixturePath(base.root, relative), mode);
    },
    mkdir: sandboxSupport.makeMkdir(base.runtime, base.root),

    /**
     * Handles the utimes operation.
     *
     * @param relative The relative input.
     * @param date The date input.
     */
    utimes: async (relative: string, date: Ro<Date>): Promise<void> => {
      const target: string = fixturePath(base.root, relative);
      await base.runtime.fs.utimes(
        target,
        date,
        date,
      );
    },
  };
};

/**
 * Builds fixture metadata and content query helpers.
 *
 * @param base The base input.
 * @returns The resulting value.
 */
const makeQueryOperations = function makeQueryOperations(
  base: Ro<BaseFixture>,
): Pick<ReadFixture, 'lstat' | 'readFile' | 'readlink'> {
  return {
    /**
     * Handles the lstat operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    lstat: async (relative: string): Promise<Stats> => await base.runtime.fs.lstat(
      fixturePath(base.root, relative),
    ),

    /**
     * Reads the file.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    readFile: async (relative: string): Promise<string> => await base.runtime.fs.readFile(
      fixturePath(base.root, relative),
      'utf8',
    ),

    /**
     * Handles the readlink operation.
     *
     * @param relative The relative input.
     * @returns The resulting value.
     */
    readlink: async (relative: string): Promise<string> => await base.runtime.fs.readlink(
      fixturePath(base.root, relative),
    ),
  };
};

/**
 * Builds the tool invocation helper bound to one run context.
 *
 * @param ctx The ctx input.
 * @returns The resulting value.
 */
const makeRun = function makeRun(ctx: Ro<RunContext>): ReadFixture['run'] {
  return async <I>(tool: Ro<ToolSpec<I>>, input: NoInfer<Ro<I>>): Promise<ToolResult> => await tool.run(
    ctx,
    input,
    {},
  );
};

/**
 * Builds a complete read fixture with a fresh recording permission gate.
 *
 * @param base The base input.
 * @returns The resulting value.
 */
const makeFixture = function makeFixture(base: Ro<BaseFixture>): ReadFixture {
  const { ctx, permission } = runContextSupport.fixture({
    runtime: base.runtime,
    sandbox: base.sandbox,
  });
  return {
    ...base,
    ...makeInputOperations(base),
    ...makeQueryOperations(base),
    ctx,
    permission,
    run: makeRun(ctx),
  };
};

/**
 * Runs a test callback against the generic filesystem fixture.
 *
 * @param run The run input.
 */
const withFixture = async function withFixture(
  run: (fixture: Ro<ReadFixture>) => void | Promise<void>,
): Promise<void> {
  await readToolSupport.withReadToolFixture(async (base): Promise<void> => {
    await run(makeFixture(base));
  });
};

/**
 * Shared filesystem fixtures and invocation helpers for ls and stat tests.
 */
export const lsSupport = {
  text: toolInvoker.text,
  withFixture,
};
