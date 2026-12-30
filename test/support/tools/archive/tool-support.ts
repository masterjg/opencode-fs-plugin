import type { Fixture as ArchiveFixture } from '@support/tools/archive/fixture.js';
import type { BoundTool } from '@support/tool/bound-tool.js';
import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

interface CreateOptions {
  readonly input?: string;
  readonly member?: string;
  readonly paths?: readonly string[];
  readonly verbose?: boolean;
}

interface CreateInput {
  readonly archive: string;
  readonly input?: string;
  readonly member?: string;
  readonly mode: 'create';
  readonly paths?: readonly string[];
  readonly verbose?: boolean;
}

interface ExtractInput {
  readonly archive: string;
  readonly directory: string;
  readonly mode: 'extract';
}

interface ListOptions {
  readonly members?: readonly string[];
  readonly verbose?: boolean;
}

interface ListInput {
  readonly archive: string;
  readonly members?: readonly string[];
  readonly mode: 'list';
  readonly verbose?: boolean;
}

/**
 * Binds the configured value.
 *
 * @param fixture The fixture input.
 * @param tool The tool input.
 * @returns The resulting value.
 */
const bind = <I>(
  fixture: Ro<ArchiveFixture>,
  tool: Ro<ToolSpec<I>>,
): BoundTool<I> => {
  const bound: BoundTool<I> = {
    /**
     * Handles the invoke operation.
     *
     * @param input The input argument.
     * @returns The resulting value.
     */
    invoke: async (input: Ro<I>): Promise<ToolResult> => await fixture.invoke(tool, input),

    /**
     * Handles the rejects operation.
     *
     * @param input The input argument.
     * @param code The code input.
     */
    rejects: async (input: Ro<I>, code: string): Promise<void> => {
      await expect(fixture.invoke(tool, input)).rejects.toMatchObject({ code });
    },
  };
  return bound;
};

/**
 * Creates the input.
 *
 * @param archive The archive argument.
 * @param options The options argument.
 * @returns The resulting value.
 */
const createInput = (
  archive: string,
  options: Ro<CreateOptions> = {},
): CreateInput => ({
  archive,
  ...typeof options.input === 'undefined' ? {} : { input: options.input },
  ...typeof options.member === 'undefined' ? {} : { member: options.member },
  mode: 'create',
  ...typeof options.paths === 'undefined' ? {} : { paths: options.paths },
  ...typeof options.verbose === 'undefined' ? {} : { verbose: options.verbose },
});

/**
 * Handles the extract input operation.
 *
 * @param archive The archive argument.
 * @param directory The directory argument.
 * @returns The resulting value.
 */
const extractInput = (archive: string, directory: string): ExtractInput => ({
  archive,
  directory,
  mode: 'extract',
});

/**
 * Handles the list input operation.
 *
 * @param archive The archive argument.
 * @param options The options argument.
 * @returns The resulting value.
 */
const listInput = (archive: string, options: Ro<ListOptions> = {}): ListInput => ({
  archive,
  ...typeof options.members === 'undefined' ? {} : { members: options.members },
  mode: 'list',
  ...typeof options.verbose === 'undefined' ? {} : { verbose: options.verbose },
});

/**
 * Handles the seed inputs operation.
 *
 * @param fixture The fixture input.
 * @param nested The nested input.
 */
const seedInputs = async (fixture: Ro<ArchiveFixture>, nested: boolean): Promise<void> => {
  const sub: string = nested ? 'dir/sub/b.txt' : 'dir/sub.txt';
  const target: string = nested ? 'sub/b.txt' : 'sub.txt';
  await fixture.write('a.txt', 'alpha\n');
  await fixture.write(sub, 'beta\n');
  await fixture.link('dir/link', target);
};

/**
 * Handles the seed walk operation.
 *
 * @param fixture The fixture input.
 */
const seedWalk = async (fixture: Ro<ArchiveFixture>): Promise<void> => {
  await fixture.write('walk/a.txt', 'a');
  await fixture.write('walk/sub/b.txt', 'b');
  await fixture.write('walk/.dot', 'd');
};

/**
 * Handles the zip bytes operation.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const zipBytes = async (fixture: Ro<ArchiveFixture>): Promise<Buffer> => {
  await fixture.write('a.txt', 'alpha\n');
  await fixture.invoke(new ZipTool(), { archive: 'out.zip', paths: ['a.txt'] });
  return await fixture.readBytes('out.zip');
};

/**
 * Shared archive tool invocation, input, and fixture helpers.
 */
export const toolSupport = {
  bind,
  createInput,
  extractInput,
  listInput,
  seedInputs,
  seedWalk,
  zipBytes,
};
